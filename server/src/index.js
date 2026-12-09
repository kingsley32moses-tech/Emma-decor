import "dotenv/config";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { pool, initDb } from "./db.js";
import { calculateSubjectMastery, calculateOverallMastery } from "./academic-mastery.js";
import { auth, allow, signToken, platformAuth } from "./auth.js";

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET must be configured with at least 32 characters.");
}
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.resolve(process.env.UPLOAD_DIR || path.resolve(__dirname, "../uploads"));
fs.mkdirSync(uploadDir,{recursive:true});
const storage = multer.diskStorage({
  destination: (_req,_file,cb)=>cb(null,uploadDir),
  filename: (_req,file,cb)=>cb(null,crypto.randomUUID()+path.extname(file.originalname).slice(0,12))
});
const upload = multer({storage, limits:{fileSize:15*1024*1024}, fileFilter:(_req,file,cb)=>{
  const ext=path.extname(file.originalname||"").toLowerCase();
  const allowedExt=[".pdf",".doc",".docx",".txt",".jpg",".jpeg",".png",".webp"];
  const allowedMime=["application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","text/plain","image/jpeg","image/png","image/webp","application/octet-stream","application/x-pdf",""];
  const ok=allowedExt.includes(ext)&&allowedMime.includes(file.mimetype);
  cb(ok?null:new Error("Unsupported file type. Choose a PDF, Word, text or image file."),ok);
}});
const profileUpload = multer({storage, limits:{fileSize:3*1024*1024}, fileFilter:(_req,file,cb)=>{
  const ok = ["image/jpeg","image/png","image/webp"].includes(file.mimetype) && /\.(jpe?g|png|webp)$/i.test(file.originalname);
  cb(ok?null:new Error("Use a JPG, PNG or WebP image."),ok);
}});
// Browser-provided MIME types and filename extensions are not proof of file
// content. Check the actual file signature before storing it as a learning asset.
async function hasExpectedUploadSignature(file){
 if(!file?.path)return false;
 const ext=path.extname(file.originalname||"").toLowerCase();
 const mime=String(file.mimetype||"").toLowerCase();
 const genericMime=["application/octet-stream",""];
 const expected={
  ".pdf":["application/pdf","application/x-pdf",...genericMime],
  ".doc":["application/msword",...genericMime],
  ".docx":["application/vnd.openxmlformats-officedocument.wordprocessingml.document",...genericMime],
  ".txt":["text/plain",...genericMime],
  ".jpg":["image/jpeg",...genericMime],".jpeg":["image/jpeg",...genericMime],
  ".png":["image/png",...genericMime],".webp":["image/webp",...genericMime]
 };
 if(!expected[ext]||!expected[ext].includes(mime))return false;
 const handle=await fs.promises.open(file.path,"r");
 try{
  const sample=Buffer.alloc(4096),{bytesRead}=await handle.read(sample,0,sample.length,0),head=sample.subarray(0,bytesRead);
  if(ext===".pdf")return head.indexOf(Buffer.from("%PDF-"))>=0;
  if(ext===".doc")return head.subarray(0,8).equals(Buffer.from([0xD0,0xCF,0x11,0xE0,0xA1,0xB1,0x1A,0xE1]));
  if(ext===".docx")return head.subarray(0,4).equals(Buffer.from([0x50,0x4B,0x03,0x04]));
  if(ext===".jpg"||ext===".jpeg")return head.length>=3&&head[0]===0xFF&&head[1]===0xD8&&head[2]===0xFF;
  if(ext===".png")return head.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A]));
  if(ext===".webp")return head.length>=12&&head.toString("ascii",0,4)==="RIFF"&&head.toString("ascii",8,12)==="WEBP";
  if(ext===".txt")return head.length>0&&!head.includes(0);
  return false;
 }finally{await handle.close();}
}
const app = express();
// Notifications are secondary side effects: a notification outage must never
// make a successfully saved assignment, grade, review or meeting look failed.
async function notifySafely(context, sql, params) {
  try { await pool.query(sql, params); }
  catch (error) {
    console.error(`Acedia ${context} notification failed:`, {code:error.code,message:error.message});
  }
}
app.disable("x-powered-by");
app.set("trust proxy", 1);
// Small in-process throttle for authentication endpoints. Use a shared store before horizontal scaling.
const loginAttempts = new Map();
function throttleLogin(req,res,next){
 const key=`${req.ip}:${req.path}`, now=Date.now(), windowMs=15*60*1000;
 let entry=loginAttempts.get(key);
 if(!entry||now-entry.startedAt>=windowMs){entry={startedAt:now,count:0};loginAttempts.set(key,entry);}
 if(entry.count>=8)return res.status(429).json({error:"Too many sign-in attempts. Wait 15 minutes and try again."});
 entry.count+=1;
 if(loginAttempts.size>5000){for(const [k,v] of loginAttempts)if(now-v.startedAt>=windowMs)loginAttempts.delete(k);}
 next();
}
// Slow public account creation and school applications as well as sign-in.
// This in-memory guard is suitable for the current single Render instance;
// use a shared Redis/database store before running multiple web instances.
const publicSignupAttempts = new Map();
function throttlePublicSignup(req,res,next){
 const key=`${req.ip}:${req.path}`, now=Date.now(), windowMs=60*60*1000;
 let entry=publicSignupAttempts.get(key);
 if(!entry||now-entry.startedAt>=windowMs){entry={startedAt:now,count:0};publicSignupAttempts.set(key,entry);}
 if(entry.count>=5)return res.status(429).json({error:"Too many account requests from this connection. Please wait an hour and try again."});
 entry.count+=1;
 if(publicSignupAttempts.size>5000){for(const [k,v] of publicSignupAttempts)if(now-v.startedAt>=windowMs)publicSignupAttempts.delete(k);}
 next();
}
// Bound optional third-party study integrations so exposed endpoints cannot
// consume an unlimited YouTube/OpenAI API quota from a single account.
const studyIntegrationAttempts=new Map();
function throttleStudyIntegration(limit,windowMs=15*60*1000){
 return (req,res,next)=>{
  const key=`${req.user?.schoolId||"none"}:${req.user?.id||req.ip}:${req.path}`,now=Date.now();
  let entry=studyIntegrationAttempts.get(key);
  if(!entry||now-entry.startedAt>=windowMs){entry={startedAt:now,count:0};studyIntegrationAttempts.set(key,entry);}
  if(entry.count>=limit)return res.status(429).json({error:"This study service has reached its short-term usage limit. Please wait a little and try again."});
  entry.count+=1;
  if(studyIntegrationAttempts.size>5000){for(const [k,v] of studyIntegrationAttempts)if(now-v.startedAt>=windowMs)studyIntegrationAttempts.delete(k);}
  next();
 };
}
// Express 4 does not automatically forward rejected async route handlers.
// Wrap async callbacks so database failures reach the central error handler
// instead of becoming unhandled promise rejections.
const asyncRoute = handler => (req,res,next) => Promise.resolve(handler(req,res,next)).catch(next);
for (const method of ["get","post","put","patch","delete","options","head"]) {
  const original = app[method].bind(app);
  app[method] = (route,...handlers) => original(route,...handlers.map(handler =>
    typeof handler === "function" && handler.constructor?.name === "AsyncFunction" ? asyncRoute(handler) : handler
  ));
}
// Keep the same contact policy for both sending and reading conversations.
function canMessage(role, targetRole) {
  if (role === "admin") return true;
  if (role === "student" || role === "parent") return ["admin", "teacher"].includes(targetRole);
  if (role === "teacher") return ["admin", "teacher", "parent"].includes(targetRole);
  return false;
}
function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function isValidTime(value) {
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

const allowedOrigin = process.env.CLIENT_ORIGIN;
app.use(cors({origin:process.env.NODE_ENV==="production" ? (allowedOrigin ? allowedOrigin.split(",").map(x=>x.trim()) : false) : true}));
app.use(express.json({limit:"8mb"}));
const configuredJitsiDomain=String(process.env.JITSI_DOMAIN||"meet.jit.si").replace(/^https?:\/\//i,"").replace(/\/$/,"");
const configuredJitsiOrigin=`https://${configuredJitsiDomain}`;
app.use((_req,res,next)=>{res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Referrer-Policy","strict-origin-when-cross-origin");res.setHeader("X-Frame-Options","DENY");res.setHeader("Permissions-Policy",`camera=(self "${configuredJitsiOrigin}"), microphone=(self "${configuredJitsiOrigin}"), display-capture=(self "${configuredJitsiOrigin}"), geolocation=()`);next();});
app.get("/api/health",async(_req,res)=>{
  try {
    await pool.query("SELECT 1");
    return res.json({ok:true,service:"Acedia API",database:"connected",registrationSchema:"ready"});
  } catch {
    // Render uses this endpoint as its health check. Return an explicit
    // unhealthy status instead of allowing a rejected async handler to escape.
    return res.status(503).json({ok:false,service:"Acedia API",database:"unavailable"});
  }
});

function avatarMediaUrl(filename,schoolId){
 const access=jwt.sign({media:"avatar",filename,schoolId},process.env.JWT_SECRET,{expiresIn:"30d"});
 return `/api/media/avatar/${filename}?access=${encodeURIComponent(access)}`;
}
function schoolLogoMediaUrl(filename,schoolId){
 const access=jwt.sign({media:"school-logo",filename,schoolId},process.env.JWT_SECRET,{expiresIn:"30d"});
 return `/api/media/school-logo/${filename}?access=${encodeURIComponent(access)}`;
}
app.get("/api/media/avatar/:filename",async(req,res)=>{
 const filename=req.params.filename;
 if(!/^[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$/i.test(filename))return res.sendStatus(404);
 try{const claims=jwt.verify(String(req.query.access||""),process.env.JWT_SECRET);if(claims.media!=="avatar"||claims.filename!==filename)return res.sendStatus(404);
 const q=await pool.query("SELECT id FROM users WHERE avatar_file=$1 AND school_id=$2",[filename,claims.schoolId]);if(!q.rowCount)return res.sendStatus(404);
 res.setHeader("Cache-Control","private, max-age=300");res.sendFile(path.join(uploadDir,filename));}catch{return res.sendStatus(404);}
});
// Signed school-logo URLs let authenticated school members view private-school branding
// without exposing private school logos through the public directory endpoint.
app.get("/api/media/school-logo/:filename",async(req,res)=>{
 const filename=req.params.filename;
 if(!/^[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$/i.test(filename))return res.sendStatus(404);
 try{
  const claims=jwt.verify(String(req.query.access||""),process.env.JWT_SECRET);
  if(claims.media!=="school-logo"||claims.filename!==filename)return res.sendStatus(404);
  const q=await pool.query("SELECT id FROM schools WHERE id=$1 AND logo_file=$2",[claims.schoolId,filename]);
  if(!q.rowCount)return res.sendStatus(404);
  res.setHeader("Cache-Control","private, max-age=300");
  res.setHeader("X-Content-Type-Options","nosniff");
  res.sendFile(path.join(uploadDir,filename));
 }catch{return res.sendStatus(404);}
});
// School logos are public only when the school has published a public profile.
app.get("/api/public/school-logo/:filename",async(req,res)=>{
 const filename=req.params.filename;
 if(!/^[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$/i.test(filename))return res.sendStatus(404);
 const q=await pool.query("SELECT id FROM schools WHERE logo_file=$1 AND is_public=TRUE",[filename]);
 if(!q.rowCount)return res.sendStatus(404);
 res.setHeader("Cache-Control","public, max-age=3600");res.sendFile(path.join(uploadDir,filename));
});
// Public school discovery endpoints intentionally run before authentication.
app.get("/api/public/schools",async(req,res)=>{
  const term=String(req.query.q||"").trim().slice(0,100), location=String(req.query.location||"").trim().slice(0,100), level=String(req.query.level||"").trim().slice(0,80);
  const q=await pool.query(`SELECT id,name,slug,description,location,phone,website,education_level,school_type,programmes,facilities,admissions,achievements,cover_url,CASE WHEN logo_file <> '' THEN '/api/public/school-logo/'||logo_file ELSE '' END AS logo_url
    FROM schools WHERE is_public=TRUE
    AND ($1='' OR name ILIKE '%'||$1||'%' OR COALESCE(description,'') ILIKE '%'||$1||'%' OR COALESCE(school_type,'') ILIKE '%'||$1||'%')
    AND ($2='' OR COALESCE(location,'') ILIKE '%'||$2||'%')
    AND ($3='' OR COALESCE(education_level,'') ILIKE '%'||$3||'%' OR COALESCE(school_type,'') ILIKE '%'||$3||'%')
    ORDER BY name LIMIT 100`,[term,location,level]); res.json(q.rows);
});
app.get("/api/public/schools/:slug",async(req,res)=>{
  const q=await pool.query(`SELECT id,name,slug,description,location,phone,website,education_level,programmes,facilities,admissions,achievements,cover_url,CASE WHEN logo_file <> '' THEN '/api/public/school-logo/'||logo_file ELSE '' END AS logo_url
    FROM schools WHERE slug=$1 AND is_public=TRUE`,[req.params.slug]);
  if(!q.rowCount)return res.status(404).json({error:"School profile not found."});
  // School posts and calendar events have no public-audience flag. Keep both
  // inside the authenticated school workspace instead of exposing them by default.
  res.json({...q.rows[0],events:[],announcements:[]});
});
app.post("/api/public/schools/:slug/apply",throttlePublicSignup,async(req,res)=>{
  const {fullName,email,password,relationship,message}=req.body||{};
  if(typeof fullName!=="string"||!fullName.trim()||typeof email!=="string"||!email.trim()||typeof password!=="string"||password.length<8||!['student','parent','teacher','staff'].includes(relationship)) return res.status(400).json({error:"Enter your name, email, a password of at least 8 characters and a valid school relationship."});
  const school=await pool.query("SELECT id FROM schools WHERE slug=$1 AND is_public=TRUE",[req.params.slug]);
  if(!school.rowCount)return res.status(404).json({error:"School profile not found."});
  const existing=await pool.query("SELECT id FROM users WHERE school_id=$1 AND lower(email)=lower($2) UNION SELECT id FROM membership_requests WHERE school_id=$1 AND lower(email)=lower($2) AND status='pending'",[school.rows[0].id,String(email).trim()]);
  if(existing.rowCount)return res.status(409).json({error:"This email already has an account or a pending application at this school."});
  const hash=await bcrypt.hash(String(password),12);
  const q=await pool.query(`INSERT INTO membership_requests(school_id,full_name,email,relationship,password_hash,message)
    VALUES($1,$2,lower($3),$4,$5,$6) RETURNING id,full_name,email,relationship,status,created_at`,[school.rows[0].id,String(fullName).trim().slice(0,140),String(email).trim(),relationship,hash,String(message||'').slice(0,1000)]);
  res.status(201).json({message:"Your application has been sent to the school for approval.",application:q.rows[0]});
});

app.post("/api/auth/register-school",throttlePublicSignup,async(req,res)=>{
  const {schoolName,name,email,password,location="",schoolType="",educationLevel="",schoolSize="",priority=""}=req.body||{};
  if(typeof schoolName!=="string"||!schoolName.trim()||typeof name!=="string"||!name.trim()||typeof email!=="string"||!email.trim()||typeof password!=="string"||password.length<8) return res.status(400).json({error:"Enter the school name, your name, email and a password of at least 8 characters."});
  const cleanSchoolName=schoolName.trim().slice(0,180), cleanName=name.trim().slice(0,140), cleanEmail=email.trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return res.status(400).json({error:"Enter a valid email address."});
  const client=await pool.connect();
  try{
    await client.query("BEGIN");
    const slug=cleanSchoolName.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")+"-"+crypto.randomBytes(3).toString("hex");
    const s=await client.query("INSERT INTO schools(name,slug,email,location,education_level,school_type,student_population,onboarding_priority,description) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *",[cleanSchoolName,slug,cleanEmail,String(location).trim().slice(0,120),String(educationLevel).trim().slice(0,80),String(schoolType).trim().slice(0,80),String(schoolSize).trim().slice(0,80),String(priority).trim().slice(0,160),`${String(schoolType).trim()} school. Main priority: ${String(priority).trim()}`.slice(0,500)]);
    await client.query("INSERT INTO school_subscriptions(school_id,amount,currency,status) VALUES($1,200000,'MWK','pending')",[s.rows[0].id]);
    const hash=await bcrypt.hash(password,12);
    const u=await client.query("INSERT INTO users(school_id,name,email,password_hash,role) VALUES($1,$2,$3,$4,'admin') RETURNING id,school_id,name,email,role",[s.rows[0].id,cleanName,cleanEmail,hash]);
    await client.query("COMMIT");
    res.status(201).json({token:signToken(u.rows[0]),user:u.rows[0],school:s.rows[0]});
  }catch(e){
    try{await client.query("ROLLBACK");}catch(rollbackError){console.error("Acedia school registration rollback failed:",rollbackError);}
    console.error("Acedia school registration failed:",{code:e.code,constraint:e.constraint,table:e.table,column:e.column,message:e.message});
    if(e.code==="23505") return res.status(409).json({error:"An account with that email already exists. Try signing in instead."});
    if(["23503","23502","42703","42P01","42804","22P02"].includes(e.code)) return res.status(503).json({error:"School registration is temporarily unavailable because the database setup needs attention. Please contact the platform administrator."});
    return res.status(500).json({error:"We couldn't finish creating the school account. Please try again. If the problem continues, contact the platform administrator."});
  }
  finally{client.release();}
});
app.post("/api/auth/register-independent",throttlePublicSignup,async(req,res)=>{
  const {name,email,password,role}=req.body||{};
  if(!["student","parent"].includes(role))return res.status(400).json({error:"Choose Student or Parent / guardian for an independent account."});
  if(typeof name!=="string"||!name.trim()||typeof email!=="string"||!email.trim()||typeof password!=="string"||password.length<8)return res.status(400).json({error:"Enter your name, a valid email address and a password of at least 8 characters."});
  const cleanName=name.trim().slice(0,140),cleanEmail=email.trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail))return res.status(400).json({error:"Enter a valid email address."});
  const client=await pool.connect();
  try{
    await client.query("BEGIN");
    const existing=await client.query("SELECT id FROM users WHERE lower(email)=lower($1)",[cleanEmail]);
    if(existing.rowCount){await client.query("ROLLBACK");return res.status(409).json({error:"This email is already registered. Sign in instead, or use another email address."});}
    const slug=`independent-${crypto.randomBytes(8).toString("hex")}`;
    const school=await client.query("INSERT INTO schools(name,slug,email,description,is_public,is_independent) VALUES($1,$2,$3,$4,FALSE,TRUE) RETURNING id,name,slug",[`Personal learning space · ${cleanName}`,slug,cleanEmail,"Private personal Acedia account"]);
    const hash=await bcrypt.hash(password,12);
    const created=await client.query("INSERT INTO users(school_id,name,email,password_hash,role) VALUES($1,$2,$3,$4,$5) RETURNING id,school_id,name,email,role",[school.rows[0].id,cleanName,cleanEmail,hash,role]);
    await client.query("COMMIT");
    const user={...created.rows[0],school_name:school.rows[0].name};
    res.status(201).json({token:signToken(user),user:{...user,is_independent:true},independent:true,message:"Your Acedia account is ready. You can connect to a school whenever you are ready."});
  }catch(e){try{await client.query("ROLLBACK")}catch{};console.error("Independent registration failed:",{code:e.code,message:e.message});if(e.code==="23505")return res.status(409).json({error:"This email is already registered. Sign in instead."});return res.status(500).json({error:"We couldn't create your account. Please try again."});}finally{client.release();}
});

app.post("/api/auth/login",throttleLogin,async(req,res)=>{
  const {email,password,schoolSlug}=req.body||{};
  if(typeof email!=="string"||!email.trim()||typeof password!=="string"||!password|| (schoolSlug!==undefined&&schoolSlug!==null&&typeof schoolSlug!=="string")) return res.status(400).json({error:"Enter your email and password, and a valid school code if required."});
  const cleanEmail=email.trim().toLowerCase();
  const cleanSchoolSlug=typeof schoolSlug==="string"?schoolSlug.trim().toLowerCase():"";
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return res.status(400).json({error:"Enter a valid email address."});
  try {
    const q=await pool.query(`SELECT u.*,s.name AS school_name,s.slug AS school_slug,s.is_independent FROM users u JOIN schools s ON s.id=u.school_id WHERE lower(trim(u.email))=$1 AND ($2::text IS NULL OR lower(s.slug)=$2) ORDER BY u.id LIMIT 2`,[cleanEmail,cleanSchoolSlug||null]);
    if(q.rowCount>1&&!cleanSchoolSlug)return res.status(409).json({error:"This email is linked to more than one school. Enter your school profile code to continue."});
    if(!q.rowCount||!(await bcrypt.compare(password,q.rows[0].password_hash))) return res.status(401).json({error:"Email or password is incorrect. Check your email and password, or use the school profile code if your email belongs to more than one school."});
    const u=q.rows[0];res.json({token:signToken(u),user:{id:u.id,school_id:u.school_id,name:u.name,email:u.email,role:u.role,school_name:u.school_name,is_independent:Boolean(u.is_independent)}});
  } catch(e) {
    console.error("Acedia login database error:",{code:e.code,message:e.message});
    return res.status(503).json({error:"Acedia couldn't verify your account because the database is temporarily unavailable. Please try again shortly. If this continues, contact your school administrator."});
  }
});
app.post("/api/auth/change-password",throttleLogin,auth,async(req,res)=>{
  const currentPassword=req.body?.currentPassword;
  const newPassword=req.body?.newPassword;
  if(typeof currentPassword!=="string"||!currentPassword||typeof newPassword!=="string"||newPassword.length<10||Buffer.byteLength(newPassword,"utf8")>72)
    return res.status(400).json({error:"Enter your current password and a new password of at least 10 characters and no more than 72 UTF-8 bytes."});
  if(newPassword===currentPassword)return res.status(400).json({error:"Your new password must be different from your current password."});
  const client=await pool.connect();
  try{
    await client.query("BEGIN");
    const account=await client.query("SELECT id,school_id,name,email,role,password_hash,session_version FROM users WHERE id=$1 AND school_id=$2 FOR UPDATE",[req.user.id,req.user.schoolId]);
    if(!account.rowCount){await client.query("ROLLBACK");return res.status(401).json({error:"Your account is no longer available. Please sign in again."});}
    const user=account.rows[0];
    if(!(await bcrypt.compare(currentPassword,user.password_hash))){await client.query("ROLLBACK");return res.status(400).json({error:"Your current password is incorrect."});}
    const recent=await client.query("SELECT password_hash FROM user_password_history WHERE user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 5",[user.id]);
    const hashes=[user.password_hash,...recent.rows.map(row=>row.password_hash)];
    for(const hash of hashes){if(await bcrypt.compare(newPassword,hash)){await client.query("ROLLBACK");return res.status(400).json({error:"Choose a password you have not used recently."});}}
    await client.query("INSERT INTO user_password_history(user_id,password_hash) VALUES($1,$2)",[user.id,user.password_hash]);
    const updated=await client.query("UPDATE users SET password_hash=$1,session_version=COALESCE(session_version,0)+1 WHERE id=$2 AND school_id=$3 RETURNING id,school_id,name,email,role,session_version",[await bcrypt.hash(newPassword,12),user.id,user.school_id]);
    await client.query("DELETE FROM user_password_history WHERE user_id=$1 AND id NOT IN (SELECT id FROM user_password_history WHERE user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 5)",[user.id]);
    await client.query("COMMIT");
    res.setHeader("Cache-Control","no-store");
    res.json({message:"Password updated. Other signed-in sessions have been invalidated.",token:signToken(updated.rows[0])});
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
});

app.post("/api/auth/platform-login",throttleLogin,async(req,res)=>{
  const email=String(req.body?.email||"").trim().toLowerCase(), password=req.body?.password;
  const configuredEmail=String(process.env.PLATFORM_ADMIN_EMAIL||"").trim().toLowerCase();
  const passwordHash=String(process.env.PLATFORM_ADMIN_PASSWORD_HASH||"");
  if(!configuredEmail||!passwordHash) return res.status(503).json({error:"Platform administrator credentials have not been configured in the deployment environment."});
  if(email!==configuredEmail||typeof password!=="string"||!(await bcrypt.compare(password,passwordHash))) return res.status(401).json({error:"Email or password is incorrect."});
  const token=jwt.sign({id:"platform-owner",role:"platform_admin",platformAdmin:true,email,name:"Acedia Platform Owner"},process.env.JWT_SECRET,{expiresIn:"4h"});
  res.json({token,user:{email,name:"Acedia Platform Owner",role:"platform_admin"}});
});

app.get("/api/auth/me",auth,async(req,res)=>{
  // This route is registered before the authenticated API middleware below,
  // so set the private-response cache policy explicitly here as well.
  res.setHeader("Cache-Control","no-store");
  const q=await pool.query("SELECT u.id,u.school_id,u.name,u.email,u.role,u.class_id,s.is_independent,CASE WHEN u.avatar_file IS NOT NULL AND u.avatar_file <> '' THEN 'AVATAR_URL_PLACEHOLDER' ELSE '' END AS avatar_url,s.name AS school_name,s.logo_file FROM users u JOIN schools s ON s.id=u.school_id WHERE u.id=$1 AND u.school_id=$2",[req.user.id,req.user.schoolId]);
  if(!q.rowCount)return res.status(401).json({error:"Your account is no longer available. Please sign in again."});
  if(q.rows[0]?.avatar_url==='AVATAR_URL_PLACEHOLDER')q.rows[0].avatar_url=avatarMediaUrl((await pool.query("SELECT avatar_file FROM users WHERE id=$1 AND school_id=$2",[req.user.id,req.user.schoolId])).rows[0].avatar_file,req.user.schoolId);
  q.rows[0].school_logo_url=q.rows[0].logo_file?schoolLogoMediaUrl(q.rows[0].logo_file,req.user.schoolId):"";
  delete q.rows[0].logo_file;
  res.json({user:q.rows[0]});
});

// TelcoMW sends IPN notifications as GET requests. The callback is deliberately
// unauthenticated, but never trusted: every notification is verified server-to-server.
function telcoConfig(){
 const key=String(process.env.TELCOMW_API_KEY||"").trim();
 const base=String(process.env.TELCOMW_API_BASE||"https://oneclient.telcomw.com").replace(/\/$/,"");
 return {key,base};
}
async function verifyAndApplyTelcoPayment(reference){
 const {key,base}=telcoConfig();
 if(!key)throw new Error("TelcoMW API is not configured.");
 const intent=await pool.query("SELECT * FROM telcomw_subscription_payment_intents WHERE reference=$1",[reference]);
 if(!intent.rowCount)return {found:false};
 const response=await fetch(`${base}/payments/receive/${encodeURIComponent(reference)}`,{headers:{Authorization:`Bearer ${key}`},signal:AbortSignal.timeout(15000)});
 const payload=await response.json().catch(()=>({}));
 if(!response.ok||payload?.status!=="success"||!payload?.feedback)throw new Error("TelcoMW could not confirm this payment yet.");
 const feedback=payload.feedback;
 if(String(feedback.reference||"")!==reference)throw new Error("TelcoMW returned a different payment reference.");
 const providerStatus=String(feedback.payment_status||"").toUpperCase();
 const providerAmount=feedback.amount===undefined?null:Number(feedback.amount);
 if(providerAmount!==null&&(!Number.isFinite(providerAmount)||Math.abs(providerAmount-Number(intent.rows[0].amount))>0.001))throw new Error("The provider amount does not match the subscription amount.");
 const client=await pool.connect();
 try{
  await client.query("BEGIN");
  const locked=await client.query("SELECT * FROM telcomw_subscription_payment_intents WHERE reference=$1 FOR UPDATE",[reference]);
  if(!locked.rowCount){await client.query("ROLLBACK");return {found:false};}
  const payment=locked.rows[0];
  if(providerStatus==="PD"&&payment.status!=="paid"){
   const sub=await client.query("SELECT * FROM school_subscriptions WHERE id=$1 AND school_id=$2 FOR UPDATE",[payment.subscription_id,payment.school_id]);
   if(!sub.rowCount)throw new Error("Subscription record not found.");
   await client.query(`UPDATE school_subscriptions SET status='active',
     starts_at=CASE WHEN status='active' AND ends_at>=CURRENT_DATE THEN starts_at ELSE CURRENT_DATE END,
     ends_at=CASE WHEN status='active' AND ends_at>=CURRENT_DATE THEN (ends_at+INTERVAL '1 month')::date ELSE (CURRENT_DATE+INTERVAL '1 month')::date END,
     updated_by='TelcoMW verified payment',updated_at=NOW() WHERE id=$1`,[payment.subscription_id]);
   const operator=String(feedback.operator||'').toLowerCase();
   const method=payment.channel==='card'?'TelcoMW Visa':operator==='airtel'?'TelcoMW Airtel Money':operator==='tnm'?'TelcoMW TNM Mpamba':'TelcoMW Mobile Money';
   await client.query(`INSERT INTO platform_subscription_payments(school_id,subscription_id,amount,currency,payment_date,method,reference,notes,verified_by)
     VALUES($1,$2,$3,'MWK',CURRENT_DATE,$4,$5,$6,'TelcoMW API status verification')`,
     [payment.school_id,payment.subscription_id,payment.amount,method,reference,String(feedback.operator||feedback.payment_comment||'Paid').slice(0,500)]);
  }
  const nextStatus=providerStatus==='PD'?'paid':payment.status;
  await client.query(`UPDATE telcomw_subscription_payment_intents SET status=$1,provider_status=$2,provider_comment=$3,
    provider_reference=$4,provider_payload=$5::jsonb,updated_at=NOW(),paid_at=CASE WHEN $1='paid' THEN COALESCE(paid_at,NOW()) ELSE paid_at END WHERE reference=$6`,
    [nextStatus,providerStatus,String(feedback.payment_comment||'').slice(0,250),String(feedback.third_party_reference||'').slice(0,120),JSON.stringify(payload),reference]);
  await client.query("COMMIT");
  return {found:true,status:nextStatus,providerStatus,comment:String(feedback.payment_comment||'')};
 }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
}
// PayPal recurring billing. A subscription is not activated on browser return;
// only a signature-verified PAYMENT.SALE.COMPLETED webhook grants access.
function paypalConfig(){
 return {clientId:String(process.env.PAYPAL_CLIENT_ID||"").trim(),secret:String(process.env.PAYPAL_CLIENT_SECRET||"").trim(),webhookId:String(process.env.PAYPAL_WEBHOOK_ID||"").trim(),planId:String(process.env.PAYPAL_PLAN_ID||"").trim(),base:String(process.env.PAYPAL_API_BASE||"https://api-m.paypal.com").replace(/\/$/,"")};
}
async function paypalAccessToken(){
 const c=paypalConfig(); if(!c.clientId||!c.secret)throw new Error("PayPal is not configured. Add the PayPal client ID and secret in Render.");
 const auth=Buffer.from(`${c.clientId}:${c.secret}`).toString("base64");
 const response=await fetch(`${c.base}/v1/oauth2/token`,{method:"POST",headers:{Authorization:`Basic ${auth}`,"Content-Type":"application/x-www-form-urlencoded"},body:"grant_type=client_credentials",signal:AbortSignal.timeout(15000)});
 const data=await response.json().catch(()=>({})); if(!response.ok||!data.access_token)throw new Error("PayPal authentication failed. Check the configured API credentials and environment."); return data.access_token;
}
app.post("/api/payments/paypal/webhook",async(req,res)=>{
 const c=paypalConfig(); if(!c.webhookId)return res.sendStatus(503);
 const header=req.headers, token=await paypalAccessToken();
 const verification={auth_algo:header["paypal-auth-algo"],cert_url:header["paypal-cert-url"],transmission_id:header["paypal-transmission-id"],transmission_sig:header["paypal-transmission-sig"],transmission_time:header["paypal-transmission-time"],webhook_id:c.webhookId,webhook_event:req.body};
 if(Object.values(verification).some(v=>!v))return res.sendStatus(400);
 const verifyResponse=await fetch(`${c.base}/v1/notifications/verify-webhook-signature`,{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify(verification),signal:AbortSignal.timeout(15000)});
 const verified=await verifyResponse.json().catch(()=>({})); if(!verifyResponse.ok||verified.verification_status!=="SUCCESS")return res.sendStatus(401);
 const event=req.body||{},eventId=String(event.id||""),eventType=String(event.event_type||""),resource=event.resource||{};
 if(!eventId||!eventType)return res.sendStatus(400);
 const providerId=String(resource.billing_agreement_id||resource.id||"");
 const client=await pool.connect();
 try{
  await client.query("BEGIN");
  const inserted=await client.query("INSERT INTO paypal_webhook_events(event_id,event_type,provider_subscription_id,payload) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(event_id) DO NOTHING RETURNING id",[eventId,eventType,providerId,JSON.stringify(event)]);
  if(!inserted.rowCount){await client.query("COMMIT");return res.sendStatus(200);}
  if(eventType==="BILLING.SUBSCRIPTION.ACTIVATED"||eventType==="BILLING.SUBSCRIPTION.UPDATED"){
   await client.query("UPDATE paypal_subscription_links SET status=$1,payer_email=$2,updated_at=NOW() WHERE provider_subscription_id=$3",[String(resource.status||"active").toLowerCase(),String(resource.subscriber?.email_address||"").slice(0,254),String(resource.id||"")]);
  }else if(eventType==="PAYMENT.SALE.COMPLETED"){
   const link=await client.query("SELECT * FROM paypal_subscription_links WHERE provider_subscription_id=$1 FOR UPDATE",[providerId]);
   if(link.rowCount){
    const amount=Number(resource.amount?.total),currency=String(resource.amount?.currency||"USD").toUpperCase(),saleId=String(resource.id||eventId);
    if(!Number.isFinite(amount)||amount<=0||!/^([A-Z]{3})$/.test(currency))throw new Error("PayPal payment event contains an invalid amount or currency.");
    await client.query(`UPDATE school_subscriptions SET status='active',starts_at=CASE WHEN status='active' AND ends_at>=CURRENT_DATE THEN starts_at ELSE CURRENT_DATE END,ends_at=CASE WHEN status='active' AND ends_at>=CURRENT_DATE THEN (ends_at+INTERVAL '1 month')::date ELSE (CURRENT_DATE+INTERVAL '1 month')::date END,updated_by='PayPal verified webhook',updated_at=NOW() WHERE id=$1 AND school_id=$2`,[link.rows[0].subscription_id,link.rows[0].school_id]);
    await client.query(`INSERT INTO platform_subscription_payments(school_id,subscription_id,amount,currency,payment_date,method,reference,notes,verified_by) VALUES($1,$2,$3,$4,CURRENT_DATE,'PayPal recurring', $5,'PayPal PAYMENT.SALE.COMPLETED webhook','PayPal signature verification') ON CONFLICT DO NOTHING`,[link.rows[0].school_id,link.rows[0].subscription_id,amount,currency,saleId]);
    await client.query("UPDATE paypal_subscription_links SET status='active',updated_at=NOW() WHERE provider_subscription_id=$1",[providerId]);
   }
  }else if(eventType==="BILLING.SUBSCRIPTION.SUSPENDED"||eventType==="BILLING.SUBSCRIPTION.PAYMENT.FAILED"){
   const providerStatus=eventType==="BILLING.SUBSCRIPTION.SUSPENDED"?"suspended":"payment_failed";
   await client.query("UPDATE paypal_subscription_links SET status=$1,updated_at=NOW() WHERE provider_subscription_id=$2",[providerStatus,String(resource.id||"")]);
   await client.query("UPDATE school_subscriptions ss SET status='past_due',updated_by='PayPal payment failure webhook',updated_at=NOW() FROM paypal_subscription_links p WHERE p.subscription_id=ss.id AND p.provider_subscription_id=$1 AND ss.ends_at<CURRENT_DATE",[String(resource.id||"")]);
  }else if(eventType==="BILLING.SUBSCRIPTION.CANCELLED"){
   await client.query("UPDATE paypal_subscription_links SET status='cancelled',updated_at=NOW() WHERE provider_subscription_id=$1",[String(resource.id||"")]);
  }
  await client.query("COMMIT"); return res.sendStatus(200);
 }catch(error){await client.query("ROLLBACK");console.error("PayPal webhook processing failed:",error.message);return res.sendStatus(500);}finally{client.release();}
});

app.get("/api/payments/telcomw/ipn",async(req,res)=>{
 const reference=String(req.query.payment_our_ref||"").trim();
 if(!/^[A-Za-z0-9]{7,20}$/.test(reference))return res.sendStatus(400);
 try{const result=await verifyAndApplyTelcoPayment(reference);return res.status(result.found?200:404).send(result.found?"OK":"NOT FOUND");}
 catch(error){console.error("TelcoMW IPN verification failed:",error.message);return res.sendStatus(503);}
});

app.use("/api",auth);
// Authenticated school APIs return private student, parent and staff data.
// Prevent browser and intermediary caches from reusing those responses.
app.use("/api",(_req,res,next)=>{res.setHeader("Cache-Control","no-store");next();});
// JWT claims establish identity, but school roles can change while a token is still valid.
// Refresh the authoritative role and account details from PostgreSQL on every school API request.
// A moved or deleted account must re-authenticate rather than continue using its old tenant token.
app.use("/api",(req,res,next)=>{
  if(req.user?.role==="platform_admin"&&req.user?.platformAdmin===true)return next();
  pool.query("SELECT id,school_id,name,email,role FROM users WHERE id=$1 AND school_id=$2",[req.user.id,req.user.schoolId])
    .then(q=>{
      if(!q.rowCount)return res.status(401).json({error:"Your account or school access has changed. Please sign in again."});
      const current=q.rows[0];
      req.user.id=current.id;
      req.user.schoolId=current.school_id;
      req.user.role=current.role;
      req.user.name=current.name;
      req.user.email=current.email;
      next();
    })
    .catch(next);
});
app.post("/api/subscription/payments/paypal",allow("admin"),async(req,res)=>{
 const c=paypalConfig(); if(!c.planId)return res.status(503).json({error:"PayPal recurring plan is not configured. Set PAYPAL_PLAN_ID after creating the monthly plan in PayPal."});
 const sub=await pool.query("SELECT * FROM school_subscriptions WHERE school_id=$1",[req.user.schoolId]);
 if(!sub.rowCount)return res.status(404).json({error:"School subscription record not found."});
 const origin=String(process.env.CLIENT_ORIGIN||"").split(",")[0].trim()||String(process.env.PUBLIC_API_URL||"").replace(/\/$/,"");
 let returnUrl,cancelUrl; try{returnUrl=new URL("/workspace/subscription?paypal=return",origin).toString();cancelUrl=new URL("/workspace/subscription?paypal=cancel",origin).toString();}catch{return res.status(503).json({error:"Set CLIENT_ORIGIN to the public HTTPS Acedia website URL."});}
 if(!returnUrl.startsWith("https://")||!cancelUrl.startsWith("https://"))return res.status(503).json({error:"PayPal checkout requires a public HTTPS CLIENT_ORIGIN."});
 const token=await paypalAccessToken(), customId=`${req.user.schoolId}:${sub.rows[0].id}`;
 const response=await fetch(`${c.base}/v1/billing/subscriptions`,{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json","PayPal-Request-Id":`acedia-${crypto.randomUUID()}`},body:JSON.stringify({plan_id:c.planId,custom_id:customId,application_context:{brand_name:"Acedia",user_action:"SUBSCRIBE_NOW",return_url:returnUrl,cancel_url:cancelUrl}}),signal:AbortSignal.timeout(20000)});
 const data=await response.json().catch(()=>({})); if(!response.ok||!data.id){console.error("PayPal subscription creation failed:",data);return res.status(502).json({error:"PayPal could not create the subscription approval session. No account access has been changed."});}
 const approval=data.links?.find(x=>x.rel==="approve"&&/^https:\/\//i.test(x.href))?.href;
 if(!approval)return res.status(502).json({error:"PayPal did not return a secure approval link. No account access has been changed."});
 await pool.query(`INSERT INTO paypal_subscription_links(school_id,subscription_id,provider_subscription_id,status) VALUES($1,$2,$3,'approval_pending') ON CONFLICT(provider_subscription_id) DO UPDATE SET status='approval_pending',updated_at=NOW()`,[req.user.schoolId,sub.rows[0].id,data.id]);
 res.status(201).json({provider:"paypal",status:"approval_pending",checkoutUrl:approval,reference:data.id,message:"Continue to PayPal to approve the recurring monthly subscription. Access is enabled only after PayPal confirms the first successful payment."});
});
app.post("/api/account/avatar",profileUpload.single("image"),async(req,res)=>{
 if(!req.file)return res.status(400).json({error:"Choose a JPG, PNG or WebP profile picture (maximum 3 MB)."});
 if(!await hasExpectedUploadSignature(req.file)){await fs.promises.unlink(req.file.path).catch(()=>{});return res.status(400).json({error:"The selected file content does not match a supported image type."});}
 try{
  const old=await pool.query("SELECT avatar_file FROM users WHERE id=$1 AND school_id=$2",[req.user.id,req.user.schoolId]);
  if(!old.rowCount){await fs.promises.unlink(req.file.path).catch(()=>{});return res.status(404).json({error:"Account not found."});}
  await pool.query("UPDATE users SET avatar_file=$1 WHERE id=$2 AND school_id=$3",[req.file.filename,req.user.id,req.user.schoolId]);
  if(old.rows[0].avatar_file)fs.unlink(path.join(uploadDir,old.rows[0].avatar_file),()=>{});
  res.json({avatar_url:avatarMediaUrl(req.file.filename,req.user.schoolId)});
 }catch(error){await fs.promises.unlink(req.file.path).catch(()=>{});throw error;}
});
app.delete("/api/account/avatar",async(req,res)=>{
 const old=await pool.query("SELECT avatar_file FROM users WHERE id=$1 AND school_id=$2",[req.user.id,req.user.schoolId]);
 await pool.query("UPDATE users SET avatar_file='' WHERE id=$1 AND school_id=$2",[req.user.id,req.user.schoolId]);
 if(old.rows[0]?.avatar_file)fs.unlink(path.join(uploadDir,old.rows[0].avatar_file),()=>{});res.json({avatar_url:""});
});
app.post("/api/school/logo",allow("admin"),profileUpload.single("image"),async(req,res)=>{
 if(!req.file)return res.status(400).json({error:"Choose a JPG, PNG or WebP school logo (maximum 3 MB)."});
 if(!await hasExpectedUploadSignature(req.file)){await fs.promises.unlink(req.file.path).catch(()=>{});return res.status(400).json({error:"The selected file content does not match a supported image type."});}
 try{
  const old=await pool.query("SELECT logo_file FROM schools WHERE id=$1",[req.user.schoolId]);
  if(!old.rowCount){await fs.promises.unlink(req.file.path).catch(()=>{});return res.status(404).json({error:"School not found."});}
  await pool.query("UPDATE schools SET logo_file=$1 WHERE id=$2",[req.file.filename,req.user.schoolId]);
  if(old.rows[0]?.logo_file)fs.unlink(path.join(uploadDir,old.rows[0].logo_file),()=>{});
  res.json({logo_url:schoolLogoMediaUrl(req.file.filename,req.user.schoolId)});
 }catch(error){await fs.promises.unlink(req.file.path).catch(()=>{});throw error;}
});
app.delete("/api/school/logo",allow("admin"),async(req,res)=>{const old=await pool.query("SELECT logo_file FROM schools WHERE id=$1",[req.user.schoolId]);await pool.query("UPDATE schools SET logo_file='' WHERE id=$1",[req.user.schoolId]);if(old.rows[0]?.logo_file)fs.unlink(path.join(uploadDir,old.rows[0].logo_file),()=>{});res.json({logo_url:""});});

app.post("/api/schools/:slug/join",async(req,res)=>{
 const relationship=req.body?.relationship;
 if(!["student","parent","teacher"].includes(relationship))return res.status(400).json({error:"Choose a valid school role."});
 const school=await pool.query("SELECT id,name FROM schools WHERE slug=$1 AND is_public=TRUE AND is_independent=FALSE",[req.params.slug]);
 if(!school.rowCount)return res.status(404).json({error:"School profile not found."});
 if(Number(school.rows[0].id)===Number(req.user.schoolId))return res.status(409).json({error:"You are already connected to this school."});
 const pending=await pool.query("SELECT id FROM membership_requests WHERE school_id=$1 AND existing_user_id=$2 AND status='pending'",[school.rows[0].id,req.user.id]);
 if(pending.rowCount)return res.status(409).json({error:"You already have a pending request for this school."});
 const current=await pool.query("SELECT name,email,password_hash FROM users WHERE id=$1 AND school_id=$2",[req.user.id,req.user.schoolId]);
 if(!current.rowCount)return res.status(404).json({error:"Your account could not be found."});
 const q=await pool.query(`INSERT INTO membership_requests(school_id,full_name,email,relationship,password_hash,existing_user_id,message)
 VALUES($1,$2,$3,$4,$5,$6,'Request submitted from an existing Acedia account.') RETURNING id,status,created_at`,[school.rows[0].id,current.rows[0].name,current.rows[0].email,relationship,current.rows[0].password_hash,req.user.id]);
 res.status(201).json({message:`Your request to join ${school.rows[0].name} has been sent. You can keep using your current account while it is reviewed.`,application:q.rows[0]});
});
// Platform-owner tokens cannot be used to call school-level endpoints.
app.use("/api",(req,res,next)=>{
 if(req.user?.role==="platform_admin" && !req.path.startsWith("/platform/")) return res.status(403).json({error:"Platform-owner accounts cannot access school workspaces."});
 next();
});
// Record successful state-changing requests without storing credentials or message bodies.
app.use("/api",(req,res,next)=>{
 if(!["POST","PUT","PATCH","DELETE"].includes(req.method)||req.path==="/auth/login")return next();
 res.on("finish",()=>{if(res.statusCode>=200&&res.statusCode<300&&req.user?.schoolId){pool.query(
  "INSERT INTO audit_events(school_id,actor_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5,$6::jsonb)",
  [req.user.schoolId,req.user.id,`${req.method} ${req.path}`,(req.path.split("/")[2]||"record").slice(0,80),String(req.params?.id||""),JSON.stringify({status:res.statusCode})]
 ).catch(e=>console.error("Audit event write failed:",e));}});
 next();
});
// Unpaid or expired school subscriptions may only view their identity and subscription status.
// The platform owner is independent of school-level subscriptions.
app.use("/api",async(req,res,next)=>{
 if(req.user?.role==="platform_admin" || req.path==="/auth/me" || (req.path==="/subscription" || req.path.startsWith("/subscription/payments"))) return next();
 try{
  const q=await pool.query("SELECT is_independent FROM schools WHERE id=$1",[req.user.schoolId]);
  if(q.rows[0]?.is_independent)return next();
  const sub=await pool.query("SELECT status,starts_at,ends_at FROM school_subscriptions WHERE school_id=$1",[req.user.schoolId]);
  const today=new Date().toISOString().slice(0,10);
  const active=sub.rowCount&&sub.rows[0].status==="active"&&(!sub.rows[0].starts_at||String(sub.rows[0].starts_at).slice(0,10)<=today)&&(!sub.rows[0].ends_at||String(sub.rows[0].ends_at).slice(0,10)>=today);
  if(!active)return res.status(402).json({error:"Your school's Acedia subscription is not active. Only the school administrator can arrange or confirm the school payment. Students, teachers and parents are not billed individually.",code:"SCHOOL_SUBSCRIPTION_REQUIRED"});
  next();
 }catch(e){next(e);}
});

// Platform-owner controls. These routes are separate from every school's admin role.
app.get("/api/platform/subscriptions",platformAuth,async(_req,res)=>{
 const q=await pool.query(`SELECT s.id school_id,s.name school_name,s.email school_email,s.slug,s.created_at,
  ss.id subscription_id,ss.plan_name,ss.amount,ss.currency,ss.status,CASE WHEN ss.status='active' AND ss.starts_at>CURRENT_DATE THEN 'pending' WHEN ss.status='active' AND ss.ends_at<CURRENT_DATE THEN 'expired' ELSE ss.status END effective_status,ss.starts_at,ss.ends_at,ss.notes,ss.updated_at,
  COALESCE((SELECT json_agg(p ORDER BY p.created_at DESC) FROM platform_subscription_payments p WHERE p.school_id=s.id),'[]'::json) payments,
  COALESCE((SELECT json_agg(pl ORDER BY pl.created_at DESC) FROM paypal_subscription_links pl WHERE pl.school_id=s.id),'[]'::json) paypal_subscriptions
  FROM schools s JOIN school_subscriptions ss ON ss.school_id=s.id ORDER BY s.created_at DESC`);
 res.json(q.rows);
});
app.patch("/api/platform/subscriptions/:schoolId",platformAuth,async(req,res)=>{
 const schoolId=Number(req.params.schoolId), status=String(req.body?.status||""), startsAt=req.body?.startsAt||null, endsAt=req.body?.endsAt||null;
 const amount=Number(req.body?.amount??200000), paymentAmount=req.body?.paymentAmount===undefined||req.body?.paymentAmount===""?null:Number(req.body.paymentAmount);
 const allowed=["pending","active","past_due","suspended","cancelled"];
 if(!Number.isInteger(schoolId)||schoolId<1||!allowed.includes(status)||!Number.isFinite(amount)||amount<=0||amount>1000000000|| (startsAt&&!isValidDate(startsAt)) || (endsAt&&!isValidDate(endsAt)) || (startsAt&&endsAt&&endsAt<startsAt) || (status==="active"&&(!startsAt||!endsAt)) || (paymentAmount!==null&&(!Number.isFinite(paymentAmount)||paymentAmount<=0||paymentAmount>1000000000||!isValidDate(String(req.body?.paymentDate||new Date().toISOString().slice(0,10)))))) return res.status(400).json({error:"Check the subscription status, dates and amounts."});
 const client=await pool.connect();
 try{await client.query("BEGIN");
  const q=await client.query("UPDATE school_subscriptions SET status=$1,amount=$2,starts_at=$3,ends_at=$4,notes=$5,updated_by=$6,updated_at=NOW() WHERE school_id=$7 RETURNING *",[status,amount,startsAt,endsAt,String(req.body?.notes||"").slice(0,1000),req.user.email,schoolId]);
  if(!q.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"School subscription not found."});}
  if(paymentAmount!==null){await client.query("INSERT INTO platform_subscription_payments(school_id,subscription_id,amount,currency,payment_date,method,reference,notes,verified_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",[schoolId,q.rows[0].id,paymentAmount,String(req.body?.currency||"MWK").slice(0,8),req.body?.paymentDate||new Date().toISOString().slice(0,10),String(req.body?.method||"WhatsApp/manual").slice(0,60),String(req.body?.reference||"").slice(0,120),String(req.body?.paymentNotes||"").slice(0,500),req.user.email]);}
  await client.query("COMMIT");res.json({subscription:q.rows[0],paymentRecorded:paymentAmount!==null});
 }catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
});
app.get("/api/subscription",allow("admin"),async(req,res)=>{
 const q=await pool.query(`SELECT ss.*,COALESCE((SELECT json_agg(p ORDER BY p.created_at DESC) FROM platform_subscription_payments p WHERE p.subscription_id=ss.id),'[]'::json) payments,
  COALESCE((SELECT json_agg(i ORDER BY i.created_at DESC) FROM (SELECT reference,amount,currency,channel,subscriber,status,provider_status,provider_comment,created_at,paid_at FROM telcomw_subscription_payment_intents WHERE subscription_id=ss.id ORDER BY created_at DESC LIMIT 10) i),'[]'::json) payment_intents
  FROM school_subscriptions ss WHERE ss.school_id=$1`,[req.user.schoolId]);
 if(!q.rowCount)return res.status(404).json({error:"School subscription record not found."});res.json(q.rows[0]);
});
app.post("/api/subscription/payments",allow("admin"),async(req,res)=>{
 const {key,base}=telcoConfig();
 if(!key)return res.status(503).json({error:"TelcoMW payments are not configured yet. Add TELCOMW_API_KEY in the server environment."});
 const channel=String(req.body?.channel||"").toLowerCase();
 if(!["wallet","card"].includes(channel))return res.status(400).json({error:"Choose Airtel Money, TNM Mpamba or Visa."});
 const sub=await pool.query("SELECT * FROM school_subscriptions WHERE school_id=$1",[req.user.schoolId]);
 if(!sub.rowCount)return res.status(404).json({error:"School subscription record not found."});
 const amount=Number(sub.rows[0].amount),currency=String(sub.rows[0].currency||"MWK").toUpperCase();
 if(currency!=="MWK"||!Number.isInteger(amount)||amount<50||amount>750000)return res.status(400).json({error:"TelcoMW checkout currently accepts MWK 50–750,000. This subscription must be billed in MWK within that range."});
 let subscriber="";
 if(channel==="wallet"){
  subscriber=String(req.body?.subscriber||"").replace(/\D/g,"");
  if(!/^\d{9,13}$/.test(subscriber))return res.status(400).json({error:"Enter a valid mobile-money phone number using 9 to 13 digits."});
 }
 const ipn=String(process.env.TELCOMW_IPN_URL||`${String(process.env.PUBLIC_API_URL||process.env.RENDER_EXTERNAL_URL||"").replace(/\/$/,"")}/api/payments/telcomw/ipn`).trim();
 let ipnUrl;try{ipnUrl=new URL(ipn);}catch{return res.status(503).json({error:"Set TELCOMW_IPN_URL to the public HTTPS callback URL for this Acedia server."});}
 if(ipnUrl.protocol!=="https:"||ipn.length>100)return res.status(503).json({error:"TELCOMW_IPN_URL must be a valid HTTPS URL no longer than 100 characters."});
 const reference=`AC${crypto.randomBytes(8).toString("hex").toUpperCase()}`;
 await pool.query(`INSERT INTO telcomw_subscription_payment_intents(school_id,subscription_id,reference,amount,currency,channel,subscriber)
  VALUES($1,$2,$3,$4,'MWK',$5,$6)`,[req.user.schoolId,sub.rows[0].id,reference,amount,channel,subscriber]);
 const payload={reference,description:`Acedia school monthly subscription`,amount,channel,ipn};
 if(channel==="wallet")payload.subscriber=subscriber;
 try{
  const response=await fetch(`${base}/payments/receive`,{method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)});
  const provider=await response.json().catch(()=>({}));
  if(!response.ok||provider?.status!=="success"){
   await pool.query("UPDATE telcomw_subscription_payment_intents SET status='failed',provider_comment=$1,provider_payload=$2::jsonb,updated_at=NOW() WHERE reference=$3",[String(provider?.message||"Provider rejected the payment request").slice(0,250),JSON.stringify(provider),reference]);
   return res.status(502).json({error:provider?.message||"TelcoMW could not start this payment. Please try again."});
  }
  const feedback=provider.feedback||{};
  if(feedback.reference&&String(feedback.reference)!==reference){await pool.query("UPDATE telcomw_subscription_payment_intents SET status='failed',provider_comment='Reference mismatch',provider_payload=$1::jsonb,updated_at=NOW() WHERE reference=$2",[JSON.stringify(provider),reference]);return res.status(502).json({error:"TelcoMW returned an unexpected payment reference. Contact Acedia support before retrying."});}
  await pool.query("UPDATE telcomw_subscription_payment_intents SET provider_reference=$1,provider_payload=$2::jsonb,updated_at=NOW() WHERE reference=$3",[String(feedback.third_party_reference||"").slice(0,120),JSON.stringify(provider),reference]);
  const checkoutUrl=[provider.checkout_url,provider.payment_url,provider.redirect_url,feedback.checkout_url,feedback.payment_url,feedback.redirect_url].find(v=>typeof v==="string"&&/^https:\/\//i.test(v))||null;
  res.status(201).json({reference,status:"pending",channel,amount,currency:"MWK",checkoutUrl,message:channel==="card"&&!checkoutUrl?"The Visa request was created, but TelcoMW did not return a hosted checkout link. Contact TelcoMW to confirm the card checkout flow is enabled for this API account.":"Payment request created. Complete the approval with your payment provider, then check the payment status."});
 }catch(error){
  await pool.query("UPDATE telcomw_subscription_payment_intents SET provider_comment=$1,updated_at=NOW() WHERE reference=$2",[String(error.message||"Provider connection error").slice(0,250),reference]);
  console.error("TelcoMW payment start failed:",error.message);return res.status(502).json({error:"We could not reach TelcoMW. Your payment request remains unconfirmed; check its status before creating another."});
 }
});
app.get("/api/subscription/payments/:reference/status",allow("admin"),async(req,res)=>{
 const reference=String(req.params.reference||"");
 const local=await pool.query("SELECT reference,status,amount,currency,channel,provider_status,provider_comment FROM telcomw_subscription_payment_intents WHERE reference=$1 AND school_id=$2",[reference,req.user.schoolId]);
 if(!local.rowCount)return res.status(404).json({error:"Payment reference not found for this school."});
 if(local.rows[0].status==="paid")return res.json({payment:local.rows[0],message:"Payment verified. Your school subscription is active."});
 try{const verified=await verifyAndApplyTelcoPayment(reference);const latest=await pool.query("SELECT reference,status,amount,currency,channel,provider_status,provider_comment FROM telcomw_subscription_payment_intents WHERE reference=$1 AND school_id=$2",[reference,req.user.schoolId]);return res.json({payment:latest.rows[0],message:verified.status==="paid"?"Payment verified. Your school subscription is active.":"Payment is not confirmed yet. Visa settlement may take 2–3 minutes; check again shortly."});}
 catch(error){return res.status(502).json({error:error.message||"Could not verify payment status with TelcoMW."});}
});

app.get("/api/dashboard",async(req,res)=>{
  const sid=req.user.schoolId, role=req.user.role, uid=req.user.id;
  let stats={students:0,teachers:0,classes:0,assignments:0,materials:0,submissions:0};
  if(role==="admin"){
    const [students,teachers,classes,assignments,materials,submissions]=await Promise.all([
      pool.query("SELECT count(*)::int n FROM users WHERE school_id=$1 AND role='student'",[sid]),
      pool.query("SELECT count(*)::int n FROM users WHERE school_id=$1 AND role='teacher'",[sid]),
      pool.query("SELECT count(*)::int n FROM classes WHERE school_id=$1",[sid]),
      pool.query("SELECT count(*)::int n FROM assignments WHERE school_id=$1",[sid]),
      pool.query("SELECT count(*)::int n FROM materials WHERE school_id=$1",[sid]),
      pool.query("SELECT count(*)::int n FROM submissions sub JOIN assignments a ON a.id=sub.assignment_id WHERE a.school_id=$1",[sid])
    ]);
    stats={students:students.rows[0].n,teachers:teachers.rows[0].n,classes:classes.rows[0].n,assignments:assignments.rows[0].n,materials:materials.rows[0].n,submissions:submissions.rows[0].n};
  }else if(role==="teacher"){
    const [students,classes,assignments,submissions]=await Promise.all([
      pool.query("SELECT count(*)::int n FROM users WHERE school_id=$1 AND role='student' AND class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$2)",[sid,uid]),
      pool.query("SELECT count(DISTINCT class_id)::int n FROM (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$2) assigned WHERE class_id IS NOT NULL",[sid,uid]),
      pool.query("SELECT count(*)::int n FROM assignments WHERE school_id=$1 AND (teacher_id=$2 OR class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$2))",[sid,uid]),
      pool.query("SELECT count(*)::int n FROM submissions sub JOIN assignments a ON a.id=sub.assignment_id JOIN users u ON u.id=sub.student_id WHERE a.school_id=$1 AND u.school_id=$1 AND (a.teacher_id=$2 OR u.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$2))",[sid,uid])
    ]);
    stats={...stats,students:students.rows[0].n,teachers:1,classes:classes.rows[0].n,assignments:assignments.rows[0].n,submissions:submissions.rows[0].n};
  }else if(role==="student"){
    const [assignments,materials,submissions]=await Promise.all([
      pool.query("SELECT count(*)::int n FROM assignments WHERE school_id=$1 AND (publish_at IS NULL OR publish_at<=NOW()) AND (class_id IS NULL OR class_id=(SELECT class_id FROM users WHERE id=$2 AND school_id=$1))",[sid,uid]),
      pool.query(`SELECT count(*)::int n FROM materials m WHERE m.uploader_id=$2 OR (m.visibility='public' AND m.moderation_status='approved') OR (m.school_id=$1 AND m.moderation_status='approved' AND (m.visibility='school' OR (m.visibility='class' AND (m.class_id IS NULL OR m.class_id=(SELECT class_id FROM users WHERE id=$2 AND school_id=$1)))))`,[sid,uid]),
      pool.query("SELECT count(*)::int n FROM submissions WHERE student_id=$1",[uid])
    ]);
    stats={...stats,assignments:assignments.rows[0].n,materials:materials.rows[0].n,submissions:submissions.rows[0].n};
  }else if(role==="parent"){
    const [students,teachers,classes,assignments]=await Promise.all([
      pool.query("SELECT count(*)::int n FROM guardian_links g JOIN users child ON child.id=g.student_id AND child.school_id=g.school_id AND child.role='student' WHERE g.school_id=$1 AND g.parent_id=$2 AND g.verified=TRUE",[sid,uid]),
      pool.query(`SELECT count(DISTINCT teacher_id)::int n FROM (
        SELECT t.teacher_id FROM timetable_entries t JOIN guardian_links g ON g.school_id=t.school_id AND g.verified=TRUE JOIN users child ON child.id=g.student_id AND child.school_id=g.school_id WHERE g.school_id=$1 AND g.parent_id=$2 AND t.class_id=child.class_id
        UNION SELECT a.teacher_id FROM assignments a JOIN guardian_links g ON g.school_id=a.school_id AND g.verified=TRUE JOIN users child ON child.id=g.student_id AND child.school_id=g.school_id WHERE g.school_id=$1 AND g.parent_id=$2 AND a.class_id=child.class_id
      ) linked_teachers`,[sid,uid]),
      pool.query("SELECT count(DISTINCT child.class_id)::int n FROM guardian_links g JOIN users child ON child.id=g.student_id AND child.school_id=g.school_id AND child.role='student' WHERE g.school_id=$1 AND g.parent_id=$2 AND g.verified=TRUE AND child.class_id IS NOT NULL",[sid,uid]),
      pool.query("SELECT count(DISTINCT a.id)::int n FROM assignments a JOIN guardian_links g ON g.school_id=a.school_id AND g.verified=TRUE JOIN users child ON child.id=g.student_id AND child.school_id=g.school_id WHERE g.school_id=$1 AND g.parent_id=$2 AND (a.publish_at IS NULL OR a.publish_at<=NOW()) AND (a.class_id IS NULL OR a.class_id=child.class_id)",[sid,uid])
    ]);
    stats={...stats,students:students.rows[0].n,teachers:teachers.rows[0].n,classes:classes.rows[0].n,assignments:assignments.rows[0].n};
  }
  res.json({role,stats});
});
// Attendance register. Every student and record is scoped to the signed-in school.
app.get("/api/operations/attendance",allow("admin","teacher"),async(req,res)=>{
 const date=String(req.query.date||new Date().toISOString().slice(0,10));
 if(!isValidDate(date))return res.status(400).json({error:"Choose a valid attendance date."});
 const q=await pool.query(`SELECT u.id AS student_id,u.name,u.email,c.name AS class_name,ar.status,ar.note,ar.attendance_date
  FROM users u LEFT JOIN classes c ON c.id=u.class_id AND c.school_id=u.school_id LEFT JOIN attendance_records ar ON ar.student_id=u.id AND ar.school_id=u.school_id AND ar.attendance_date=$2::date
  WHERE u.school_id=$1 AND u.role='student' AND ($3::text<>'teacher' OR u.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$4 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$4)) ORDER BY c.name NULLS LAST,u.name`,[req.user.schoolId,date,req.user.role,req.user.id]);
 res.json({date,students:q.rows});
});
app.post("/api/operations/attendance",allow("admin","teacher"),async(req,res)=>{
 const {studentId,date,status,note}=req.body||{};
 const studentKey=typeof studentId==="number"?studentId:(typeof studentId==="string"&&/^\d+$/.test(studentId)?Number(studentId):NaN);
 if(!Number.isSafeInteger(studentKey)||studentKey<=0||!isValidDate(String(date||''))||!['present','absent','late','excused'].includes(status)|| (note!==undefined&&note!==null&&typeof note!=="string"))return res.status(400).json({error:"Choose a valid student, date, attendance status and text note."});
 const student=await pool.query("SELECT id,class_id FROM users WHERE id=$1 AND school_id=$2 AND role='student'",[studentKey,req.user.schoolId]);
 if(!student.rowCount)return res.status(404).json({error:"Student not found in this school."});
 if(req.user.role==="teacher"){
  const allowed=await pool.query(`SELECT 1 FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3
   UNION SELECT 1 FROM assignments WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 LIMIT 1`,[req.user.schoolId,req.user.id,student.rows[0].class_id]);
  if(!allowed.rowCount)return res.status(403).json({error:"You can only mark attendance for your assigned classes."});
 }
 const q=await pool.query(`INSERT INTO attendance_records(school_id,student_id,attendance_date,status,note,marked_by) VALUES($1,$2,$3,$4,$5,$6)
  ON CONFLICT(school_id,student_id,attendance_date) DO UPDATE SET status=EXCLUDED.status,note=EXCLUDED.note,marked_by=EXCLUDED.marked_by,created_at=NOW() RETURNING *`,[req.user.schoolId,studentKey,date,status,(note||'').trim().slice(0,500),req.user.id]);
 res.status(201).json(q.rows[0]);
});
// Fee ledger is visible only to school administrators; it records payments but does not collect money.
app.get("/api/operations/fees",allow("admin"),async(req,res)=>{
 const q=await pool.query(`SELECT f.*,u.name AS student_name,c.name AS class_name FROM fee_records f JOIN users u ON u.id=f.student_id AND u.school_id=f.school_id AND u.role='student' LEFT JOIN classes c ON c.id=u.class_id AND c.school_id=u.school_id WHERE f.school_id=$1 ORDER BY f.created_at DESC LIMIT 500`,[req.user.schoolId]);res.json(q.rows);
});
app.post("/api/operations/fees",allow("admin"),async(req,res)=>{
 const {studentId,description,amount,currency,dueDate,notes}=req.body||{};const studentKey=typeof studentId==="number"?studentId:(typeof studentId==="string"&&/^\d+$/.test(studentId)?Number(studentId):NaN);const n=Number(amount),code=String(currency||"MWK").trim().toUpperCase();
 if(!Number.isSafeInteger(studentKey)||studentKey<=0||typeof description!=="string"||!description.trim()||description.trim().length>160||!Number.isFinite(n)||n<=0||n>1000000000||Math.round(n*100)!==n*100||(notes!==undefined&&notes!==null&&typeof notes!=="string"))return res.status(400).json({error:"Enter a valid student, fee description (up to 160 characters), amount to two decimal places and text notes."});
 if(!/^[A-Z]{3}$/.test(code))return res.status(400).json({error:"Enter a valid three-letter currency code, such as MWK."});
 if(dueDate!==undefined&&dueDate!==null&&dueDate!==""&&!isValidDate(dueDate))return res.status(400).json({error:"Enter a valid fee due date."});
 const student=await pool.query("SELECT id FROM users WHERE id=$1 AND school_id=$2 AND role='student'",[studentKey,req.user.schoolId]);if(!student.rowCount)return res.status(404).json({error:"Student not found in this school."});
 const q=await pool.query(`INSERT INTO fee_records(school_id,student_id,description,amount,currency,due_date,notes,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,[req.user.schoolId,studentKey,description.trim(),n,code,dueDate||null,(notes||'').trim().slice(0,500),req.user.id]);res.status(201).json(q.rows[0]);
});
app.post("/api/operations/fees/:id/record-payment",allow("admin"),async(req,res)=>{
 const feeId=Number(req.params.id),body=req.body||{},amount=Number(body.amount),method=body.method===undefined?"Cash":body.method,paymentDate=body.paymentDate===undefined?new Date().toISOString().slice(0,10):body.paymentDate,reference=body.reference===undefined?"":body.reference,notes=body.notes===undefined?"":body.notes;
 if(!Number.isSafeInteger(feeId)||feeId<=0||!Number.isFinite(amount)||amount<=0||amount>1000000000||Math.round(amount*100)!==amount*100||typeof method!=="string"||!method.trim()||method.length>40||typeof reference!=="string"||reference.length>100||typeof notes!=="string"||notes.length>500||typeof paymentDate!=="string"||!isValidDate(paymentDate))return res.status(400).json({error:"Enter a valid fee record, payment amount to two decimal places, method, reference, notes and date."});
 const client=await pool.connect();try{await client.query("BEGIN");
 const fee=await client.query("SELECT * FROM fee_records WHERE id=$1 AND school_id=$2 FOR UPDATE",[feeId,req.user.schoolId]);
 if(!fee.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"Fee record not found in this school."});}
 const f=fee.rows[0],balance=Number(f.amount)-Number(f.amount_paid);if(amount>balance+0.0001){await client.query("ROLLBACK");return res.status(400).json({error:`Payment exceeds the remaining balance of ${balance.toFixed(2)} ${f.currency}.`});}
 await client.query("INSERT INTO fee_payment_transactions(school_id,fee_record_id,student_id,amount,currency,payment_date,method,reference,notes,received_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",[req.user.schoolId,f.id,f.student_id,amount,f.currency,paymentDate,method.trim(),reference.trim(),notes.trim(),req.user.id]);
 let remaining=amount;
 const installments=await client.query("SELECT id,amount,amount_paid FROM fee_installments WHERE fee_record_id=$1 AND school_id=$2 AND status<>'paid' ORDER BY installment_no FOR UPDATE",[f.id,req.user.schoolId]);
 for(const inst of installments.rows){if(remaining<=0)break;const due=Number(inst.amount)-Number(inst.amount_paid),applied=Math.min(due,remaining);await client.query("UPDATE fee_installments SET amount_paid=amount_paid+$1,status=CASE WHEN amount_paid+$1>=amount THEN 'paid' WHEN amount_paid+$1>0 THEN 'part-paid' ELSE 'unpaid' END WHERE id=$2",[applied,inst.id]);remaining-=applied;}
 const updated=await client.query("UPDATE fee_records SET amount_paid=amount_paid+$1,status=CASE WHEN amount_paid+$1>=amount THEN 'paid' WHEN amount_paid+$1>0 THEN 'part-paid' ELSE 'unpaid' END WHERE id=$2 AND school_id=$3 RETURNING *",[amount,f.id,req.user.schoolId]);
 await client.query("COMMIT");res.json(updated.rows[0]);
 }catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
});
app.get("/api/finance/fees",allow("admin"),async(req,res)=>{const q=await pool.query(`SELECT f.*,u.name student_name,c.name class_name,COALESCE((SELECT json_agg(i ORDER BY i.installment_no) FROM fee_installments i WHERE i.fee_record_id=f.id AND i.school_id=f.school_id),'[]'::json) installments,COALESCE((SELECT json_agg(p ORDER BY p.payment_date DESC,p.id DESC) FROM fee_payment_transactions p WHERE p.fee_record_id=f.id AND p.school_id=f.school_id),'[]'::json) payments FROM fee_records f JOIN users u ON u.id=f.student_id AND u.school_id=f.school_id AND u.role='student' LEFT JOIN classes c ON c.id=u.class_id AND c.school_id=u.school_id WHERE f.school_id=$1 ORDER BY f.due_date NULLS LAST,f.created_at DESC LIMIT 1000`,[req.user.schoolId]);res.json(q.rows);});
app.post("/api/finance/fees/:id/installments",allow("admin"),async(req,res)=>{
 const feeId=Number(req.params.id);if(!Number.isSafeInteger(feeId)||feeId<=0)return res.status(400).json({error:"Enter a valid fee record."});
 const count=Number(req.body?.count),firstDue=String(req.body?.firstDue||""),intervalDays=Number(req.body?.intervalDays||30);
 if(!Number.isInteger(count)||count<2||count>24||!isValidDate(firstDue)||!Number.isInteger(intervalDays)||intervalDays<7||intervalDays>366)return res.status(400).json({error:"Choose 2–24 instalments, a first due date and an interval of 7–366 days."});
 const client=await pool.connect();try{await client.query("BEGIN");const q=await client.query("SELECT * FROM fee_records WHERE id=$1 AND school_id=$2 FOR UPDATE",[feeId,req.user.schoolId]);if(!q.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"Fee record not found."});}const f=q.rows[0];const existing=await client.query("SELECT id FROM fee_installments WHERE fee_record_id=$1",[f.id]);if(existing.rowCount){await client.query("ROLLBACK");return res.status(409).json({error:"An instalment schedule already exists for this fee."});}const outstanding=Number(f.amount)-Number(f.amount_paid);if(outstanding<=0){await client.query("ROLLBACK");return res.status(400).json({error:"This fee is already fully paid."});}const cents=Math.round(outstanding*100),base=Math.floor(cents/count),remainder=cents%count;for(let i=0;i<count;i++){const due=new Date(firstDue+"T12:00:00Z");due.setUTCDate(due.getUTCDate()+i*intervalDays);const date=due.toISOString().slice(0,10),part=(base+(i<remainder?1:0))/100;await client.query("INSERT INTO fee_installments(school_id,fee_record_id,installment_no,amount,due_date) VALUES($1,$2,$3,$4,$5)",[req.user.schoolId,f.id,i+1,part,date]);}await client.query("COMMIT");res.status(201).json({created:count,message:`Created ${count} instalments for ${f.currency} ${outstanding.toFixed(2)}.`});}catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
});
app.get("/api/finance/fees/:id/payments",allow("admin"),async(req,res)=>{const feeId=Number(req.params.id);if(!Number.isSafeInteger(feeId)||feeId<=0)return res.status(400).json({error:"Enter a valid fee record."});const q=await pool.query("SELECT p.*,u.name AS received_by_name FROM fee_payment_transactions p LEFT JOIN users u ON u.id=p.received_by WHERE p.fee_record_id=$1 AND p.school_id=$2 ORDER BY p.payment_date DESC,p.id DESC",[feeId,req.user.schoolId]);res.json(q.rows);});
app.get("/api/operations/timetable",allow("admin","teacher"),async(req,res)=>{
 const q=await pool.query(`SELECT t.*,c.name AS class_name,u.name AS teacher_name FROM timetable_entries t JOIN classes c ON c.id=t.class_id AND c.school_id=t.school_id LEFT JOIN users u ON u.id=t.teacher_id AND u.school_id=t.school_id WHERE t.school_id=$1 AND ($2::text<>'teacher' OR t.teacher_id=$3) ORDER BY t.weekday,t.starts_at`,[req.user.schoolId,req.user.role,req.user.id]);res.json(q.rows);
});
app.post("/api/operations/timetable",allow("admin"),async(req,res)=>{
 const {classId,subject,teacherId,weekday,startsAt,endsAt,room}=req.body||{};const classKey=typeof classId==="number"?classId:(typeof classId==="string"&&/^\d+$/.test(classId)?Number(classId):NaN);const teacherKey=teacherId===undefined||teacherId===null||teacherId===""?null:(typeof teacherId==="number"?teacherId:(typeof teacherId==="string"&&/^\d+$/.test(teacherId)?Number(teacherId):NaN));const day=Number(weekday);
 if(!Number.isSafeInteger(classKey)||classKey<=0||!Number.isSafeInteger(day)||day<1||day>7||typeof subject!=="string"||!subject.trim()||subject.trim().length>120||!isValidTime(startsAt)||!isValidTime(endsAt)||endsAt<=startsAt|| (teacherKey!==null&&(!Number.isSafeInteger(teacherKey)||teacherKey<=0)) || (room!==undefined&&room!==null&&typeof room!=="string"))return res.status(400).json({error:"Enter a valid class, subject, teacher, weekday and start/end times."});
 const client=await pool.connect();try{
  await client.query("BEGIN");
  // Serialize schedule conflict checks within this school so concurrent timetable
  // submissions cannot create overlapping lessons for the same class or teacher.
  await client.query("SELECT pg_advisory_xact_lock(74131,$1::int)",[req.user.schoolId]);
  const c=await client.query("SELECT id FROM classes WHERE id=$1 AND school_id=$2",[classKey,req.user.schoolId]);if(!c.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"Class not found in this school."});}
  if(teacherKey!==null){const t=await client.query("SELECT id FROM users WHERE id=$1 AND school_id=$2 AND role IN ('teacher','admin')",[teacherKey,req.user.schoolId]);if(!t.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"Teacher not found in this school."});}}
  const conflict=await client.query(`SELECT id,CASE WHEN class_id=$2 THEN 'class' ELSE 'teacher' END AS conflict_type FROM timetable_entries WHERE school_id=$1 AND weekday=$4 AND starts_at<$6 AND ends_at>$5 AND (class_id=$2 OR ($3::int IS NOT NULL AND teacher_id=$3)) LIMIT 1`,[req.user.schoolId,classKey,teacherKey,day,startsAt,endsAt]);
  if(conflict.rowCount){await client.query("ROLLBACK");return res.status(409).json({error:conflict.rows[0].conflict_type==="class"?"This class already has a lesson during that time.":"This teacher is already assigned to a lesson during that time."});}
  const q=await client.query(`INSERT INTO timetable_entries(school_id,class_id,subject,teacher_id,weekday,starts_at,ends_at,room,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,[req.user.schoolId,classKey,subject.trim(),teacherKey,day,startsAt,endsAt,(room||"").trim().slice(0,80),req.user.id]);
  await client.query("COMMIT");res.status(201).json(q.rows[0]);
 }catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
});

app.get("/api/reports",allow("admin","teacher"),async(req,res)=>{
  const sid=req.user.schoolId;
  const q=await pool.query(`WITH scores AS (
    SELECT s.student_id, s.score::numeric AS percent FROM submissions s JOIN assignments a ON a.id=s.assignment_id
      WHERE a.school_id=$1 AND s.score IS NOT NULL
    UNION ALL
    SELECT qa.student_id, (qa.score::numeric*100/NULLIF(qa.total,0)) AS percent FROM quiz_attempts qa JOIN quizzes q ON q.id=qa.quiz_id
      WHERE q.school_id=$1 AND qa.total>0
  ), per_student AS (
    SELECT u.id,u.name,u.class_id,c.name AS class_name,AVG(sc.percent)::numeric(6,2) AS average_score,
      MAX(sc.percent)::numeric(6,2) AS highest_score,MIN(sc.percent)::numeric(6,2) AS lowest_score,COUNT(sc.percent)::int AS assessments
    FROM users u LEFT JOIN classes c ON c.id=u.class_id AND c.school_id=u.school_id LEFT JOIN scores sc ON sc.student_id=u.id
    WHERE u.school_id=$1 AND u.role='student' AND ($2::text<>'teacher' OR u.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$3 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$3)) GROUP BY u.id,u.name,u.class_id,c.name
  ), study AS (SELECT student_id,COUNT(*)::int AS sessions,SUM(minutes)::int AS minutes FROM (
    SELECT student_id,duration_minutes AS minutes FROM study_sessions WHERE school_id=$1
    UNION ALL SELECT student_id,CEIL(duration_seconds/60.0)::int AS minutes FROM learning_focus_sessions WHERE school_id=$1 AND status='completed'
  ) recorded GROUP BY student_id)
  SELECT p.*,COALESCE(st.sessions,0) AS study_sessions,COALESCE(st.minutes,0) AS study_minutes
  FROM per_student p LEFT JOIN study st ON st.student_id=p.id ORDER BY p.average_score DESC NULLS LAST,p.name`,[sid,req.user.role,req.user.id]);
  const graded=q.rows.filter(x=>x.average_score!==null);
  const all=graded.map(x=>Number(x.average_score));
  res.json({students:q.rows,summary:{assessedStudents:graded.length,averageScore:all.length?Number((all.reduce((a,b)=>a+b,0)/all.length).toFixed(1)):null,highestScore:all.length?Math.max(...all):null,lowestScore:all.length?Math.min(...all):null}});
});
app.get("/api/study-sessions",async(req,res)=>{
  const targetId=req.user.role==="student"?req.user.id:Number(req.query.studentId||req.user.id);
  if(targetId!==req.user.id){
    if(req.user.role!=="teacher"&&req.user.role!=="admin")return res.status(403).json({error:"You can only view your own study history."});
    const valid=await pool.query("SELECT id FROM users WHERE id=$1 AND school_id=$2 AND role='student'",[targetId,req.user.schoolId]);
    if(!valid.rowCount)return res.status(404).json({error:"Student not found in this school."});if(req.user.role==="teacher"){const allowed=await pool.query("SELECT 1 FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 AND class_id=(SELECT class_id FROM users WHERE id=$3) UNION SELECT 1 FROM assignments WHERE school_id=$1 AND teacher_id=$2 AND class_id=(SELECT class_id FROM users WHERE id=$3) LIMIT 1",[req.user.schoolId,req.user.id,targetId]);if(!allowed.rowCount)return res.status(403).json({error:"You can only view study history for your assigned classes."});}
  }
  const q=await pool.query("SELECT id,subject,topic,duration_minutes,effectiveness,reflection,studied_at FROM study_sessions WHERE school_id=$1 AND student_id=$2 ORDER BY studied_at DESC LIMIT 500",[req.user.schoolId,targetId]);
  res.json(q.rows);
});
app.post("/api/study-sessions",allow("student","teacher","admin"),async(req,res)=>{
  const {subject,topic,durationMinutes,effectiveness,reflection}=req.body||{};
  const minutes=Number(durationMinutes), rating=Number(effectiveness);
  if(!subject?.trim()||!topic?.trim()||!Number.isInteger(minutes)||minutes<1||minutes>720||!Number.isInteger(rating)||rating<1||rating>5)
    return res.status(400).json({error:"Enter a subject, topic, duration (1–720 minutes) and an effectiveness rating from 1 to 5."});
  const q=await pool.query("INSERT INTO study_sessions(school_id,student_id,subject,topic,duration_minutes,effectiveness,reflection) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,subject,topic,duration_minutes,effectiveness,reflection,studied_at",[req.user.schoolId,req.user.id,subject.trim(),topic.trim(),minutes,rating,String(reflection||"").slice(0,2000)]);
  res.status(201).json(q.rows[0]);
});

// Resource-linked Study Room APIs. Every record is scoped to the authenticated student.
async function accessibleStudyMaterial(user, materialId) {
 // Keep Study Room access aligned with the main Materials library. In particular,
 // teachers must be able to open class resources shared with their assigned classes.
 const q=await pool.query(`SELECT m.id,m.school_id,m.title,m.subject,m.visibility,m.moderation_status
   FROM materials m JOIN users u ON u.id=$2 AND u.school_id=$3
   WHERE m.id=$1 AND (
     m.uploader_id=$2
     OR (m.visibility='public' AND m.moderation_status='approved')
     OR (m.school_id=$3 AND m.moderation_status='approved' AND (
       m.visibility='school'
       OR (m.visibility='class' AND (
         $4='admin' OR m.class_id IS NULL OR m.class_id=u.class_id
         OR ($4='teacher' AND m.class_id IN (
           SELECT class_id FROM timetable_entries WHERE school_id=$3 AND teacher_id=$2
           UNION SELECT class_id FROM assignments WHERE school_id=$3 AND teacher_id=$2
         ))
         OR ($4='parent' AND m.class_id IN (
           SELECT child.class_id FROM guardian_links g
           JOIN users child ON child.id=g.student_id
           WHERE g.school_id=$3 AND g.parent_id=$2 AND g.verified=TRUE
         ))
       ))
     ))
   )`,[materialId,user.id,user.schoolId,user.role]);
 return q.rows[0]||null;
}
app.get("/api/study/schedule",allow("student"),async(req,res)=>{
 const q=await pool.query("SELECT id,weekday,subject,topic,starts_at,ends_at,resource_id FROM student_study_schedule WHERE school_id=$1 AND student_id=$2 ORDER BY weekday,starts_at",[req.user.schoolId,req.user.id]);res.json(q.rows);
});
app.post("/api/study/schedule",allow("student"),async(req,res)=>{
 const weekday=Number(req.body?.weekday),subject=String(req.body?.subject||"").trim().slice(0,100),topic=String(req.body?.topic||"").trim().slice(0,180),startsAt=String(req.body?.startsAt||""),endsAt=String(req.body?.endsAt||""),resourceId=req.body?.resourceId?Number(req.body.resourceId):null;
 if(!Number.isInteger(weekday)||weekday<0||weekday>6||!subject||!/^([01]\d|2[0-3]):[0-5]\d$/.test(startsAt)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(endsAt)||startsAt>=endsAt)return res.status(400).json({error:"Choose a subject, day and valid start and end times."});
 if(resourceId&&!await accessibleStudyMaterial(req.user,resourceId))return res.status(404).json({error:"The selected learning resource is not available to you."});
 const q=await pool.query("INSERT INTO student_study_schedule(school_id,student_id,weekday,subject,topic,starts_at,ends_at,resource_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,weekday,subject,topic,starts_at,ends_at,resource_id",[req.user.schoolId,req.user.id,weekday,subject,topic,startsAt,endsAt,resourceId]);res.status(201).json(q.rows[0]);
});
app.delete("/api/study/schedule/:id",allow("student"),async(req,res)=>{const q=await pool.query("DELETE FROM student_study_schedule WHERE id=$1 AND school_id=$2 AND student_id=$3 RETURNING id",[req.params.id,req.user.schoolId,req.user.id]);if(!q.rowCount)return res.status(404).json({error:"Study schedule entry not found."});res.json({ok:true});});
app.get("/api/study/resources/:id/state",async(req,res)=>{
 const material=await accessibleStudyMaterial(req.user,req.params.id);if(!material)return res.status(404).json({error:"This learning resource is not available to you."});
 const [progress,notes,bookmarks,journey]=await Promise.all([
  pool.query("SELECT last_page,total_pages,updated_at FROM resource_study_progress WHERE school_id=$1 AND student_id=$2 AND material_id=$3",[req.user.schoolId,req.user.id,material.id]),
  pool.query("SELECT id,page_number,content,shared_with_teacher,updated_at FROM resource_study_notes WHERE school_id=$1 AND student_id=$2 AND material_id=$3 ORDER BY page_number",[req.user.schoolId,req.user.id,material.id]),
  pool.query("SELECT id,page_number,label,created_at FROM resource_study_bookmarks WHERE school_id=$1 AND student_id=$2 AND material_id=$3 ORDER BY page_number",[req.user.schoolId,req.user.id,material.id]),
  pool.query("SELECT id,method,target_minutes,page_seconds,break_minutes,break_after_pages,break_mode,break_interval_minutes,status,current_page,total_pages,active_seconds,resumed_at,started_at FROM resource_study_journeys WHERE school_id=$1 AND student_id=$2 AND material_id=$3 AND status IN ('active','paused') ORDER BY started_at DESC LIMIT 1",[req.user.schoolId,req.user.id,material.id])
 ]);res.json({progress:progress.rows[0]||null,notes:notes.rows,bookmarks:bookmarks.rows,journey:journey.rows[0]||null});
});
app.put("/api/study/resources/:id/note",async(req,res)=>{
 const material=await accessibleStudyMaterial(req.user,req.params.id);if(!material)return res.status(404).json({error:"This learning resource is not available to you."});const page=Number(req.body?.pageNumber),content=String(req.body?.content||"").slice(0,12000);if(!Number.isInteger(page)||page<1)return res.status(400).json({error:"Choose a valid document page."});
 const q=await pool.query("INSERT INTO resource_study_notes(school_id,student_id,material_id,page_number,content,shared_with_teacher) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(student_id,material_id,page_number) DO UPDATE SET content=EXCLUDED.content,shared_with_teacher=EXCLUDED.shared_with_teacher,updated_at=NOW() RETURNING id,page_number,content,shared_with_teacher,updated_at",[req.user.schoolId,req.user.id,material.id,page,content,Boolean(req.body?.shareWithTeacher)]);res.json(q.rows[0]);
});
app.post("/api/study/resources/:id/bookmarks",async(req,res)=>{
 const material=await accessibleStudyMaterial(req.user,req.params.id);if(!material)return res.status(404).json({error:"This learning resource is not available to you."});const page=Number(req.body?.pageNumber),label=String(req.body?.label||"").trim().slice(0,120);if(!Number.isInteger(page)||page<1)return res.status(400).json({error:"Choose a valid document page."});
 const q=await pool.query("INSERT INTO resource_study_bookmarks(school_id,student_id,material_id,page_number,label) VALUES($1,$2,$3,$4,$5) ON CONFLICT(student_id,material_id,page_number) DO UPDATE SET label=EXCLUDED.label RETURNING id,page_number,label,created_at",[req.user.schoolId,req.user.id,material.id,page,label]);res.status(201).json(q.rows[0]);
});
app.delete("/api/study/resources/:id/bookmarks/:bookmarkId",async(req,res)=>{const q=await pool.query("DELETE FROM resource_study_bookmarks WHERE id=$1 AND material_id=$2 AND school_id=$3 AND student_id=$4 RETURNING id",[req.params.bookmarkId,req.params.id,req.user.schoolId,req.user.id]);if(!q.rowCount)return res.status(404).json({error:"Bookmark not found."});res.json({ok:true});});
app.put("/api/study/resources/:id/progress",async(req,res)=>{
 const material=await accessibleStudyMaterial(req.user,req.params.id);if(!material)return res.status(404).json({error:"This learning resource is not available to you."});const page=Number(req.body?.lastPage),total=Number(req.body?.totalPages)||null;if(!Number.isInteger(page)||page<1|| (total&&(!Number.isInteger(total)||total<page)))return res.status(400).json({error:"Invalid reading progress."});
 const q=await pool.query("INSERT INTO resource_study_progress(school_id,student_id,material_id,last_page,total_pages) VALUES($1,$2,$3,$4,$5) ON CONFLICT(student_id,material_id) DO UPDATE SET last_page=EXCLUDED.last_page,total_pages=COALESCE(EXCLUDED.total_pages,resource_study_progress.total_pages),updated_at=NOW() RETURNING last_page,total_pages,updated_at",[req.user.schoolId,req.user.id,material.id,page,total]);res.json(q.rows[0]);
});
app.post("/api/study/journeys",async(req,res)=>{
 const material=await accessibleStudyMaterial(req.user,req.body?.materialId);if(!material)return res.status(404).json({error:"This learning resource is not available to you."});const method=String(req.body?.method||"normal"),target=Number(req.body?.targetMinutes||30),pageSeconds=Number(req.body?.pageSeconds||90),breakMinutes=Number(req.body?.breakMinutes||5),breakAfter=Number(req.body?.breakAfterPages||1),breakMode=String(req.body?.breakMode||"pages"),breakInterval=Number(req.body?.breakIntervalMinutes||25);if(!["normal","2x","pomodoro"].includes(method)||!Number.isInteger(target)||target<1||target>720||!Number.isInteger(pageSeconds)||pageSeconds<15||pageSeconds>1800||!Number.isInteger(breakMinutes)||breakMinutes<1||breakMinutes>60||!Number.isInteger(breakAfter)||breakAfter<1||breakAfter>30||!["pages","interval"].includes(breakMode)||!Number.isInteger(breakInterval)||breakInterval<5||breakInterval>180)return res.status(400).json({error:"Review your study method settings."});
 const client=await pool.connect();
 try{
  await client.query("BEGIN");
  // Serialise journey creation per learner so two devices cannot both pass
  // the active-journey check and insert duplicate rows for the same resource.
  const learner=await client.query("SELECT id FROM users WHERE id=$1 AND school_id=$2 FOR UPDATE",[req.user.id,req.user.schoolId]);
  if(!learner.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"Learner account not found."});}
  await client.query("UPDATE resource_study_journeys SET status='abandoned',ended_at=COALESCE(ended_at,NOW()),resumed_at=NULL WHERE school_id=$1 AND student_id=$2 AND material_id=$3 AND status IN ('active','paused') AND id<>(SELECT id FROM resource_study_journeys WHERE school_id=$1 AND student_id=$2 AND material_id=$3 AND status IN ('active','paused') ORDER BY started_at DESC,id DESC LIMIT 1)",[req.user.schoolId,req.user.id,material.id]);
  const existing=await client.query("SELECT id,method,target_minutes,page_seconds,break_minutes,break_after_pages,break_mode,break_interval_minutes,status,current_page,total_pages,active_seconds,resumed_at,started_at FROM resource_study_journeys WHERE school_id=$1 AND student_id=$2 AND material_id=$3 AND status IN ('active','paused') ORDER BY started_at DESC,id DESC LIMIT 1",[req.user.schoolId,req.user.id,material.id]);
  if(existing.rowCount){await client.query("COMMIT");return res.json(existing.rows[0]);}
  const q=await client.query("INSERT INTO resource_study_journeys(school_id,student_id,material_id,subject,topic,method,target_minutes,page_seconds,break_minutes,break_after_pages,break_mode,break_interval_minutes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id,method,target_minutes,page_seconds,break_minutes,break_after_pages,break_mode,break_interval_minutes,status,current_page,total_pages,active_seconds,resumed_at,started_at",[req.user.schoolId,req.user.id,material.id,material.subject||"General",String(req.body?.topic||material.title||"").slice(0,180),method,target,pageSeconds,breakMinutes,breakAfter,breakMode,breakInterval]);
  await client.query("COMMIT");res.status(201).json(q.rows[0]);
 }catch(error){try{await client.query("ROLLBACK");}catch{}throw error;}finally{client.release();}
});
app.patch("/api/study/journeys/:id",async(req,res)=>{
 const found=await pool.query("SELECT id,status FROM resource_study_journeys WHERE id=$1 AND school_id=$2 AND student_id=$3",[req.params.id,req.user.schoolId,req.user.id]);if(!found.rowCount)return res.status(404).json({error:"Study session not found."});const action=String(req.body?.action||"");let q;
 if(action==="pause")q=await pool.query("UPDATE resource_study_journeys SET active_seconds=active_seconds+CASE WHEN status='active' AND resumed_at IS NOT NULL THEN GREATEST(0,EXTRACT(EPOCH FROM (NOW()-resumed_at))::int) ELSE 0 END,status='paused',paused_at=NOW(),resumed_at=NULL,current_page=GREATEST(1,COALESCE($4,current_page)) WHERE id=$1 AND school_id=$2 AND student_id=$3 AND status IN ('active','paused') RETURNING id,status,active_seconds,current_page",[req.params.id,req.user.schoolId,req.user.id,Number(req.body?.currentPage)||null]);
 else if(action==="resume")q=await pool.query("UPDATE resource_study_journeys SET status='active',resumed_at=NOW(),paused_at=NULL WHERE id=$1 AND school_id=$2 AND student_id=$3 AND status='paused' RETURNING id,status,active_seconds,current_page",[req.params.id,req.user.schoolId,req.user.id]);
 else if(action==="checkpoint")q=await pool.query("UPDATE resource_study_journeys SET active_seconds=active_seconds+CASE WHEN status='active' AND resumed_at IS NOT NULL THEN GREATEST(0,EXTRACT(EPOCH FROM (NOW()-resumed_at))::int) ELSE 0 END,resumed_at=NOW(),current_page=GREATEST(1,COALESCE($4,current_page)) WHERE id=$1 AND school_id=$2 AND student_id=$3 AND status='active' RETURNING id,status,active_seconds,current_page,resumed_at",[req.params.id,req.user.schoolId,req.user.id,Number(req.body?.currentPage)||null]);
 else if(action==="progress"){
  const page=Number(req.body?.currentPage),total=Number(req.body?.totalPages)||null;
  if(!Number.isInteger(page)||page<1||(total!==null&&(!Number.isInteger(total)||total<page)))return res.status(400).json({error:"Invalid page number."});
  const client=await pool.connect();
  try{
   await client.query("BEGIN");
   const updated=await client.query("UPDATE resource_study_journeys SET current_page=$4,total_pages=COALESCE($5,total_pages),pages_visited=CASE WHEN pages_visited @> to_jsonb(ARRAY[$4]::int[]) THEN pages_visited ELSE pages_visited || to_jsonb($4::int) END WHERE id=$1 AND school_id=$2 AND student_id=$3 AND status IN ('active','paused') RETURNING id,material_id,status,active_seconds,current_page,total_pages",[req.params.id,req.user.schoolId,req.user.id,page,total]);
   if(!updated.rowCount){await client.query("ROLLBACK");return res.status(409).json({error:"This study session can no longer be changed."});}
   await client.query("INSERT INTO resource_study_progress(school_id,student_id,material_id,last_page,total_pages) VALUES($1,$2,$3,$4,$5) ON CONFLICT(student_id,material_id) DO UPDATE SET last_page=EXCLUDED.last_page,total_pages=COALESCE(EXCLUDED.total_pages,resource_study_progress.total_pages),updated_at=NOW()",[req.user.schoolId,req.user.id,updated.rows[0].material_id,page,total]);
   await client.query("COMMIT");return res.json(updated.rows[0]);
  }catch(error){try{await client.query("ROLLBACK");}catch{}throw error;}finally{client.release();}
 }
 else if(action==="finish"){const reflections={studied:String(req.body?.studied||"").slice(0,1000),understood:String(req.body?.understood||"").slice(0,2000),difficult:String(req.body?.difficult||"").slice(0,2000),next:String(req.body?.next||"").slice(0,1000)};q=await pool.query("UPDATE resource_study_journeys SET active_seconds=active_seconds+CASE WHEN status='active' AND resumed_at IS NOT NULL THEN GREATEST(0,EXTRACT(EPOCH FROM (NOW()-resumed_at))::int) ELSE 0 END,status='completed',ended_at=NOW(),resumed_at=NULL,reflections=$4::jsonb,current_page=GREATEST(1,COALESCE($5,current_page)) WHERE id=$1 AND school_id=$2 AND student_id=$3 AND status IN ('active','paused') RETURNING id,status,active_seconds,current_page,started_at,ended_at,reflections",[req.params.id,req.user.schoolId,req.user.id,JSON.stringify(reflections),Number(req.body?.currentPage)||null]);}
 else return res.status(400).json({error:"Choose pause, resume, progress or finish."});if(!q?.rowCount)return res.status(409).json({error:"This study session can no longer be changed."});res.json(q.rows[0]);
});
app.post("/api/study/journeys/:id/recalls",async(req,res)=>{
 const page=Number(req.body?.pageNumber),question=String(req.body?.question||"").trim().slice(0,1000),answer=String(req.body?.answer||"").trim().slice(0,8000);if(!Number.isInteger(page)||page<1||!answer)return res.status(400).json({error:"Add a written answer for a valid page."});
 const journey=await pool.query("SELECT id,material_id FROM resource_study_journeys WHERE id=$1 AND school_id=$2 AND student_id=$3",[req.params.id,req.user.schoolId,req.user.id]);if(!journey.rowCount)return res.status(404).json({error:"Study journey not found."});
 const q=await pool.query("INSERT INTO resource_study_recalls(school_id,student_id,material_id,journey_id,page_number,question,answer) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,page_number,question,answer,created_at",[req.user.schoolId,req.user.id,journey.rows[0].material_id,journey.rows[0].id,page,question,answer]);res.status(201).json(q.rows[0]);
});
app.get("/api/academic/study-journeys",allow("admin","teacher"),async(req,res)=>{
 const studentId=req.query.studentId?Number(req.query.studentId):null;if(studentId&&!Number.isInteger(studentId))return res.status(400).json({error:"Invalid student ID."});
 const q=await pool.query(`SELECT j.id,j.student_id,u.name AS student_name,u.class_id,c.name AS class_name,m.title AS resource_title,j.subject,j.topic,j.method,j.status,j.current_page,j.total_pages,j.active_seconds,j.started_at,j.ended_at,j.reflections
 FROM resource_study_journeys j JOIN users u ON u.id=j.student_id AND u.school_id=j.school_id AND u.role='student' LEFT JOIN classes c ON c.id=u.class_id AND c.school_id=u.school_id JOIN materials m ON m.id=j.material_id AND m.school_id=j.school_id
 WHERE j.school_id=$1 AND ($2::int IS NULL OR j.student_id=$2) AND ($3='admin' OR EXISTS(SELECT 1 FROM timetable_entries t WHERE t.school_id=$1 AND t.teacher_id=$4 AND t.class_id=u.class_id) OR EXISTS(SELECT 1 FROM assignments a WHERE a.school_id=$1 AND a.teacher_id=$4 AND a.class_id=u.class_id))
 ORDER BY j.started_at DESC LIMIT 300`,[req.user.schoolId,studentId,req.user.role,req.user.id]);res.json(q.rows);
});
app.get("/api/academic/study-journeys/:id/recalls",allow("admin","teacher"),async(req,res)=>{
 const q=await pool.query(`SELECT j.student_id,u.class_id,j.material_id FROM resource_study_journeys j JOIN users u ON u.id=j.student_id WHERE j.id=$1 AND j.school_id=$2`,[req.params.id,req.user.schoolId]);if(!q.rowCount)return res.status(404).json({error:"Study journey not found."});if(req.user.role==="teacher"){const allowed=await pool.query("SELECT 1 FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 UNION SELECT 1 FROM assignments WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 LIMIT 1",[req.user.schoolId,req.user.id,q.rows[0].class_id]);if(!allowed.rowCount)return res.status(403).json({error:"You can only review learning evidence for your assigned classes."});}
 const recalls=await pool.query("SELECT id,page_number,question,answer,created_at FROM resource_study_recalls WHERE school_id=$1 AND student_id=$2 AND journey_id=$3 ORDER BY created_at",[req.user.schoolId,q.rows[0].student_id,req.params.id]);res.json(recalls.rows);
});
app.get("/api/academic/study-journeys/:id/shared-notes",allow("admin","teacher"),async(req,res)=>{
 const q=await pool.query(`SELECT j.student_id,u.class_id,j.material_id FROM resource_study_journeys j JOIN users u ON u.id=j.student_id WHERE j.id=$1 AND j.school_id=$2`,[req.params.id,req.user.schoolId]);if(!q.rowCount)return res.status(404).json({error:"Study journey not found."});if(req.user.role==="teacher"){const allowed=await pool.query("SELECT 1 FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 UNION SELECT 1 FROM assignments WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 LIMIT 1",[req.user.schoolId,req.user.id,q.rows[0].class_id]);if(!allowed.rowCount)return res.status(403).json({error:"You can only review learning records for your assigned classes."});}
 const notes=await pool.query("SELECT id,material_id,page_number,content,updated_at FROM resource_study_notes WHERE school_id=$1 AND student_id=$2 AND material_id=$3 AND shared_with_teacher=TRUE ORDER BY updated_at DESC LIMIT 500",[req.user.schoolId,q.rows[0].student_id,q.rows[0].material_id]);res.json(notes.rows);
});
app.get("/api/study/youtube",throttleStudyIntegration(60),async(req,res)=>{
 const query=String(req.query.q||"").trim().slice(0,240);if(!query)return res.status(400).json({error:"Enter a topic to search for."});const key=process.env.YOUTUBE_API_KEY;if(!key)return res.json({configured:false,searchUrl:`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,items:[]});
 const r=await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=6&safeSearch=strict&q=${encodeURIComponent(query)}&key=${encodeURIComponent(key)}`);const data=await r.json();if(!r.ok)return res.status(502).json({error:data?.error?.message||"YouTube search is temporarily unavailable."});res.json({configured:true,items:(data.items||[]).map(x=>({videoId:x.id?.videoId,title:x.snippet?.title||"Untitled video",description:x.snippet?.description||"",channel:x.snippet?.channelTitle||"",thumbnail:x.snippet?.thumbnails?.medium?.url||x.snippet?.thumbnails?.default?.url||""})).filter(x=>x.videoId)});
});
app.post("/api/study/ask",throttleStudyIntegration(20),async(req,res)=>{
 const key=process.env.OPENAI_API_KEY;if(!key)return res.status(503).json({error:"AI tutoring is not configured for this Acedia deployment yet."});const question=String(req.body?.question||"").trim().slice(0,2000),pageText=String(req.body?.pageText||"").trim().slice(0,12000);if(!question||!pageText)return res.status(400).json({error:"Provide a question and readable text from the current page."});
 const r=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},body:JSON.stringify({model:process.env.OPENAI_MODEL||"gpt-4o-mini",temperature:0.2,messages:[{role:"system",content:"You are Acedia's study tutor. Explain the supplied page in clear, age-appropriate language. Ground your answer in the page text. If the page does not contain enough information, say so and distinguish any general explanation from what the page states. Encourage reasoning rather than simply giving answers."},{role:"user",content:`Current page text:\n${pageText}\n\nStudent question: ${question}`} ]})});const data=await r.json();if(!r.ok)return res.status(502).json({error:data?.error?.message||"The AI tutor could not answer right now."});res.json({answer:data.choices?.[0]?.message?.content||"No answer was returned."});
});
// Teacher Academic Management Workspace: shared school policy and class-scoped student directory.
const defaultAcademicPolicy={allowedMethods:["quiz_assessment","show_working","oral_explanation","practical_evidence","learning_journal","open_book_application"],defaultMethods:["quiz_assessment","show_working","open_book_application"],requireTeacherReview:true,teacherCanCustomize:true,classRanking:true,schoolRanking:true};
app.get("/api/academic/policy",allow("admin","teacher"),async(req,res)=>{
 const q=await pool.query("SELECT allowed_methods,default_methods,require_teacher_review,teacher_can_customize,class_ranking,school_ranking FROM school_academic_policies WHERE school_id=$1",[req.user.schoolId]);
 const r=q.rows[0];res.json(r?{allowedMethods:r.allowed_methods,defaultMethods:r.default_methods,requireTeacherReview:r.require_teacher_review,teacherCanCustomize:r.teacher_can_customize,classRanking:r.class_ranking,schoolRanking:r.school_ranking}:defaultAcademicPolicy);
});
app.put("/api/academic/policy",allow("admin"),async(req,res)=>{
 const b=req.body||{},valid=new Set(Object.keys({quiz_assessment:1,show_working:1,oral_explanation:1,practical_evidence:1,learning_journal:1,open_book_application:1}));
 const allowed=Array.isArray(b.allowedMethods)?[...new Set(b.allowedMethods.filter(x=>valid.has(x)))]:[];
 const defaults=Array.isArray(b.defaultMethods)?[...new Set(b.defaultMethods.filter(x=>valid.has(x)&&allowed.includes(x)))]:[];
 if(!allowed.length||!defaults.length)return res.status(400).json({error:"Select at least one permitted method and one default method."});
 const q=await pool.query(`INSERT INTO school_academic_policies(school_id,allowed_methods,default_methods,require_teacher_review,teacher_can_customize,class_ranking,school_ranking,updated_by,updated_at) VALUES($1,$2::jsonb,$3::jsonb,$4,$5,$6,$7,$8,NOW()) ON CONFLICT(school_id) DO UPDATE SET allowed_methods=EXCLUDED.allowed_methods,default_methods=EXCLUDED.default_methods,require_teacher_review=EXCLUDED.require_teacher_review,teacher_can_customize=EXCLUDED.teacher_can_customize,class_ranking=EXCLUDED.class_ranking,school_ranking=EXCLUDED.school_ranking,updated_by=EXCLUDED.updated_by,updated_at=NOW() RETURNING *`,[req.user.schoolId,JSON.stringify(allowed),JSON.stringify(defaults),true,b.teacherCanCustomize!==false,b.classRanking!==false,b.schoolRanking!==false,req.user.id]);
 const r=q.rows[0];res.json({allowedMethods:r.allowed_methods,defaultMethods:r.default_methods,requireTeacherReview:r.require_teacher_review,teacherCanCustomize:r.teacher_can_customize,classRanking:r.class_ranking,schoolRanking:r.school_ranking});
});
app.get("/api/academic/overview",allow("admin","teacher"),async(req,res)=>{
 let classIds=null;
 if(req.user.role==="teacher"){
  const assigned=await pool.query(`SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 AND class_id IS NOT NULL UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$2 AND class_id IS NOT NULL`,[req.user.schoolId,req.user.id]);
  classIds=assigned.rows.map(x=>Number(x.class_id));
 }
 const params=[req.user.schoolId];let classWhere="";
 if(classIds){params.push(classIds);classWhere=" AND u.class_id=ANY($2::int[])";}
 const [studentsQ,classesQ,summaryQ]=await Promise.all([
  pool.query(`WITH scores AS (SELECT s.student_id,COALESCE(NULLIF(TRIM(a.subject),''),'General') subject,s.score::numeric pct FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE a.school_id=$1 AND s.score IS NOT NULL UNION ALL SELECT qa.student_id,COALESCE(NULLIF(TRIM(q.subject),''),'General'),qa.score::numeric*100/NULLIF(qa.total,0) FROM quiz_attempts qa JOIN quizzes q ON q.id=qa.quiz_id WHERE q.school_id=$1 AND qa.total>0 UNION ALL SELECT er.student_id,COALESCE(NULLIF(TRIM(er.subject),''),'General'),er.score::numeric*100/NULLIF(er.max_score,0) FROM exam_results er JOIN examinations ex ON ex.id=er.exam_id WHERE er.school_id=$1 AND ex.status='published' AND er.max_score>0), subject_perf AS (SELECT student_id,subject,AVG(pct)::numeric(6,2) subject_average,COUNT(*)::int subject_assessments FROM scores GROUP BY student_id,subject), perf AS (SELECT student_id,AVG(subject_average)::numeric(6,2) average_score,SUM(subject_assessments)::int assessments,COUNT(*)::int subjects_assessed,JSONB_AGG(JSONB_BUILD_OBJECT('subject',subject,'average',subject_average,'assessments',subject_assessments) ORDER BY subject) subjects FROM subject_perf GROUP BY student_id), study AS (SELECT student_id,COUNT(*)::int study_sessions FROM study_sessions WHERE school_id=$1 GROUP BY student_id) SELECT u.id,u.name,u.email,u.class_id,c.name class_name,p.average_score,COALESCE(p.assessments,0) assessments,COALESCE(p.subjects_assessed,0) subjects_assessed,COALESCE(p.subjects,'[]'::jsonb) subjects,COALESCE(st.study_sessions,0) study_sessions FROM users u LEFT JOIN classes c ON c.id=u.class_id AND c.school_id=u.school_id LEFT JOIN perf p ON p.student_id=u.id LEFT JOIN study st ON st.student_id=u.id WHERE u.school_id=$1 AND u.role='student' ${classWhere} ORDER BY p.average_score DESC NULLS LAST,u.name`,params),
  pool.query(`SELECT id,name,year_group FROM classes WHERE school_id=$1 ${classIds?"AND id=ANY($2::int[])":""} ORDER BY name`,params),
  pool.query(`SELECT COUNT(*) FILTER(WHERE status='approved')::int reviewed_tasks,COUNT(DISTINCT student_id) FILTER(WHERE status='approved')::int students_with_tasks FROM daily_learning_tasks WHERE school_id=$1 AND ($2::text<>'teacher' OR student_id IN (SELECT id FROM users WHERE school_id=$1 AND class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$3 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$3)))`,[req.user.schoolId,req.user.role,req.user.id])
 ]);
 const assessed=studentsQ.rows.filter(x=>x.average_score!==null);const avg=assessed.length?Number((assessed.reduce((n,x)=>n+Number(x.average_score),0)/assessed.length).toFixed(1)):null;
 res.json({students:studentsQ.rows,classes:classesQ.rows,assignedClassIds:classIds,summary:{students:studentsQ.rowCount,assessed:assessed.length,average:avg,reviewedTasks:summaryQ.rows[0]?.reviewed_tasks||0}});
});

// Learning accountability: daily tasks, tracked focus sessions and school-defined achievement levels.
app.get("/api/learning/grade-scale",async(req,res)=>{
 const q=await pool.query("SELECT grade_code,label,min_percent,max_percent,rank_order FROM school_grade_bands WHERE school_id=$1 ORDER BY rank_order, min_percent DESC",[req.user.schoolId]);
 res.json(q.rows);
});
app.put("/api/learning/grade-scale",allow("admin"),async(req,res)=>{
 const bands=Array.isArray(req.body?.bands)?req.body.bands:[];
 if(bands.length<2||bands.length>10)return res.status(400).json({error:"Add between 2 and 10 grade bands."});
 const clean=bands.map((b,i)=>({grade:String(b.grade||b.grade_code||"").trim().toUpperCase().slice(0,8),label:String(b.label||"").trim().slice(0,80),min:Number(b.min),max:Number(b.max),order:i+1}));
 if(clean.some(b=>!b.grade||!Number.isFinite(b.min)||!Number.isFinite(b.max)||b.min<0||b.max>100||b.min>b.max))return res.status(400).json({error:"Each grade needs a name and valid minimum/maximum percentages between 0 and 100."});
 const sorted=[...clean].sort((a,b)=>a.min-b.min);
 if(Math.abs(sorted[0].min)>0.001||Math.abs(sorted[sorted.length-1].max-100)>0.001)return res.status(400).json({error:"Grade bands must cover the full range from 0% to 100%."});
 for(let i=1;i<sorted.length;i++){const gap=sorted[i].min-sorted[i-1].max;if(Math.abs(gap-0.01)>0.001)return res.status(400).json({error:"Grade bands must be continuous at two-decimal precision, without gaps or overlaps."});}
 if(new Set(clean.map(b=>b.grade)).size!==clean.length)return res.status(400).json({error:"Each grade name must be unique."});
 const client=await pool.connect();try{await client.query("BEGIN");await client.query("DELETE FROM school_grade_bands WHERE school_id=$1",[req.user.schoolId]);for(const b of clean)await client.query("INSERT INTO school_grade_bands(school_id,grade_code,label,min_percent,max_percent,rank_order) VALUES($1,$2,$3,$4,$5,$6)",[req.user.schoolId,b.grade,b.label,b.min,b.max,b.order]);await client.query("COMMIT");const q=await pool.query("SELECT grade_code,label,min_percent,max_percent,rank_order FROM school_grade_bands WHERE school_id=$1 ORDER BY rank_order",[req.user.schoolId]);res.json(q.rows);}catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
});
app.get("/api/learning/tasks",async(req,res)=>{
 const params=[req.user.schoolId];let where="t.school_id=$1";
 if(req.user.role==="student"){params.push(req.user.id);where+=" AND t.student_id=$2";}
 else if(req.user.role==="parent")return res.status(403).json({error:"Use the verified Parent Portal to view a linked student's learning record."});
 else {if(req.user.role==="teacher"){params.push(req.user.id);where+=" AND EXISTS (SELECT 1 FROM users student WHERE student.id=t.student_id AND student.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$"+params.length+" UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$"+params.length+"))";}if(req.query.studentId){params.push(Number(req.query.studentId));where+=` AND t.student_id=$${params.length}`;}if(req.query.classId){params.push(Number(req.query.classId));where+=` AND u.class_id=$${params.length}`;}}
 const q=await pool.query(`SELECT t.*,u.name AS student_name,c.name AS class_name,a.name AS assigned_by_name FROM daily_learning_tasks t JOIN users u ON u.id=t.student_id AND u.school_id=t.school_id AND u.role='student' LEFT JOIN classes c ON c.id=u.class_id AND c.school_id=u.school_id JOIN users a ON a.id=t.assigned_by AND a.school_id=t.school_id WHERE ${where} ORDER BY t.task_date DESC,t.due_at NULLS LAST,t.created_at DESC LIMIT 500`,params);res.json(q.rows);
});
app.post("/api/learning/tasks",allow("admin","teacher"),async(req,res)=>{
 const {studentId,classId,title,subject,instructions,taskDate,dueAt,estimatedMinutes}=req.body||{};const mins=Number(estimatedMinutes||30);
 if(!String(title||"").trim()||!Number.isInteger(mins)||mins<1||mins>720)return res.status(400).json({error:"Enter a task title and an estimated study time between 1 and 720 minutes."});
 if(!isValidDate(String(taskDate||new Date().toISOString().slice(0,10))))return res.status(400).json({error:"Choose a valid study date."});if(dueAt&&Number.isNaN(new Date(dueAt).getTime()))return res.status(400).json({error:"Choose a valid task due date and time."});
 const policyQ=await pool.query("SELECT allowed_methods,teacher_can_customize FROM school_academic_policies WHERE school_id=$1",[req.user.schoolId]);const policy=policyQ.rows[0]||{allowed_methods:defaultAcademicPolicy.allowedMethods,default_methods:defaultAcademicPolicy.defaultMethods,teacher_can_customize:true};const requested=Array.isArray(req.body?.verificationMethods)?req.body.verificationMethods:(policy.default_methods||defaultAcademicPolicy.defaultMethods);const methods=[...new Set(requested.filter(x=>policy.allowed_methods.includes(x)))];if(!methods.length)return res.status(400).json({error:"Choose at least one verification method permitted by your school."});if(req.user.role==="teacher"&&!policy.teacher_can_customize&&JSON.stringify(methods.slice().sort())!==JSON.stringify((policy.default_methods||defaultAcademicPolicy.defaultMethods).slice().sort()))return res.status(403).json({error:"Your school administrator has disabled per-activity verification changes."});
 let targets=[];if(studentId){const q=await pool.query("SELECT id,class_id FROM users WHERE id=$1 AND school_id=$2 AND role='student'",[studentId,req.user.schoolId]);if(!q.rowCount)return res.status(404).json({error:"Student not found in this school."});if(req.user.role==="teacher"){const a=await pool.query("SELECT 1 FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 UNION SELECT 1 FROM assignments WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 LIMIT 1",[req.user.schoolId,req.user.id,q.rows[0].class_id]);if(!a.rowCount)return res.status(403).json({error:"You can only assign tasks to students in your assigned classes."});}targets=[Number(studentId)];}else if(classId){if(req.user.role==="teacher"){const a=await pool.query("SELECT 1 FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 UNION SELECT 1 FROM assignments WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 LIMIT 1",[req.user.schoolId,req.user.id,classId]);if(!a.rowCount)return res.status(403).json({error:"You can only assign tasks to your assigned classes."});}const q=await pool.query("SELECT id FROM users WHERE class_id=$1 AND school_id=$2 AND role='student' ORDER BY name",[classId,req.user.schoolId]);if(!q.rowCount)return res.status(400).json({error:"This class has no students to assign the task to."});targets=q.rows.map(x=>x.id);}else return res.status(400).json({error:"Choose a student or a class."});
 const client=await pool.connect();try{await client.query("BEGIN");const saved=[];for(const sid of targets){const q=await client.query("INSERT INTO daily_learning_tasks(school_id,student_id,assigned_by,title,subject,instructions,task_date,due_at,estimated_minutes,verification_methods) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb) RETURNING *",[req.user.schoolId,sid,req.user.id,String(title).trim().slice(0,180),String(subject||"General").trim().slice(0,100),String(instructions||"").slice(0,4000),taskDate||new Date().toISOString().slice(0,10),dueAt||null,mins,JSON.stringify(methods)]);saved.push(q.rows[0]);}
 await client.query("COMMIT");
 await notifySafely("new study task",`INSERT INTO user_notifications(school_id,user_id,title,body,category,link) SELECT $1,id,$2,$3,'learning','/learning' FROM users WHERE id=ANY($4::int[])`,[req.user.schoolId,`New study task: ${String(title).trim().slice(0,120)}`,`A new ${subject||"learning"} task has been added to your daily study plan.`,targets]);
 res.status(201).json({created:saved.length,tasks:saved});}catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
});
app.patch("/api/learning/tasks/:id/submit",allow("student"),upload.single("evidence"),async(req,res)=>{
 const cleanup=async()=>{if(req.file?.path)await fs.promises.unlink(req.file.path).catch(()=>{});};
 if(req.file&&!await hasExpectedUploadSignature(req.file)){await cleanup();return res.status(400).json({error:"The evidence file content does not match its declared file type."});}
 const note=String(req.body?.completionNote||"").trim().slice(0,2000);
 if(!note){await cleanup();return res.status(400).json({error:"Add a short note about what you completed before submitting this task."});}
 try{
  const current=await pool.query("SELECT verification_methods FROM daily_learning_tasks WHERE id=$1 AND school_id=$2 AND student_id=$3 AND status IN ('pending','in_progress','needs_revision')",[req.params.id,req.user.schoolId,req.user.id]);
  if(!current.rowCount){await cleanup();return res.status(404).json({error:"This task is not available to your account, or it has already been approved."});}
  const methods=current.rows[0].verification_methods||[];
  if(methods.some(x=>["show_working","practical_evidence"].includes(x))&&!req.file){return res.status(400).json({error:"This activity requires a written or practical evidence file. Attach a PDF, Word document or image before submitting."});}
  const q=await pool.query("UPDATE daily_learning_tasks SET status='submitted',completion_note=$1,evidence_note=$1,evidence_file=COALESCE($2,evidence_file),evidence_name=COALESCE($3,evidence_name),evidence_mime=COALESCE($4,evidence_mime),submitted_at=NOW(),reviewed_by=NULL,reviewed_at=NULL,review_note='' WHERE id=$5 AND school_id=$6 AND student_id=$7 AND status IN ('pending','in_progress','needs_revision') RETURNING *",[note,req.file?.filename||null,req.file?.originalname||null,req.file?.mimetype||null,req.params.id,req.user.schoolId,req.user.id]);
  if(!q.rowCount){await cleanup();return res.status(404).json({error:"This task is not available to your account, or it has already been approved."});}
  // Notifications are helpful but must not turn a successful evidence save into a false failure.
  pool.query("INSERT INTO user_notifications(school_id,user_id,title,body,category,link) SELECT $1,u.id,'Study task submitted',$2,'learning','/learning' FROM users u WHERE u.school_id=$1 AND u.role IN ('admin','teacher')",[req.user.schoolId,`${req.user.name} submitted: ${q.rows[0].title}`]).catch(e=>console.error("Study-task notification failed:",e));
  res.json(q.rows[0]);
 }catch(error){await cleanup();throw error;}
});
app.get("/api/learning/tasks/:id/evidence",async(req,res)=>{
 const q=await pool.query("SELECT t.evidence_file,t.evidence_name,t.student_id,u.class_id FROM daily_learning_tasks t JOIN users u ON u.id=t.student_id WHERE t.id=$1 AND t.school_id=$2",[req.params.id,req.user.schoolId]);if(!q.rowCount||!q.rows[0].evidence_file)return res.status(404).json({error:"No uploaded evidence is available."});const r=q.rows[0];if(req.user.role==="parent")return res.status(403).json({error:"Use the verified Parent Portal to access a linked student record."});if(req.user.role==="student"&&Number(r.student_id)!==Number(req.user.id))return res.status(403).json({error:"You cannot view another student's evidence."});if(req.user.role==="teacher"){const a=await pool.query("SELECT 1 FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 UNION SELECT 1 FROM assignments WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 LIMIT 1",[req.user.schoolId,req.user.id,r.class_id]);if(!a.rowCount)return res.status(403).json({error:"You can only review evidence from your assigned classes."});}const file=path.resolve(uploadDir,path.basename(r.evidence_file));if(!file.startsWith(uploadDir+path.sep)||!fs.existsSync(file))return res.status(404).json({error:"The uploaded evidence file is no longer available."});res.download(file,r.evidence_name||"student-evidence");
});
app.patch("/api/learning/tasks/:id/review",allow("admin","teacher"),async(req,res)=>{
 const status=req.body?.status;if(!["approved","needs_revision"].includes(status))return res.status(400).json({error:"Choose approved or needs revision."});
 if(req.user.role==="teacher"){const access=await pool.query("SELECT u.class_id FROM daily_learning_tasks t JOIN users u ON u.id=t.student_id WHERE t.id=$1 AND t.school_id=$2",[req.params.id,req.user.schoolId]);if(!access.rowCount)return res.status(404).json({error:"Submitted task not found."});const allowed=await pool.query("SELECT 1 FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 UNION SELECT 1 FROM assignments WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 LIMIT 1",[req.user.schoolId,req.user.id,access.rows[0].class_id]);if(!allowed.rowCount)return res.status(403).json({error:"You can only review tasks from your assigned classes."});}
 const reviewNote=String(req.body?.reviewNote||"").trim().slice(0,2000);if(status==="needs_revision"&&!reviewNote)return res.status(400).json({error:"Explain what the student needs to improve before requesting a revision."});const taskInfo=await pool.query("SELECT verification_methods FROM daily_learning_tasks WHERE id=$1 AND school_id=$2 AND status='submitted'",[req.params.id,req.user.schoolId]);if(!taskInfo.rowCount)return res.status(404).json({error:"Submitted task not found."});if(status==="approved"&&(taskInfo.rows[0].verification_methods||[]).includes("oral_explanation")&&!reviewNote)return res.status(400).json({error:"Record the result of the oral follow-up before approving this activity."});
 const q=await pool.query("UPDATE daily_learning_tasks SET status=$1,reviewed_by=$2,reviewed_at=NOW(),review_note=$3 WHERE id=$4 AND school_id=$5 AND status='submitted' RETURNING *",[status,req.user.id,reviewNote,req.params.id,req.user.schoolId]);if(!q.rowCount)return res.status(404).json({error:"Submitted task not found."});await notifySafely("study task review", "INSERT INTO user_notifications(school_id,user_id,title,body,category,link) VALUES($1,$2,$3,$4,'learning','/learning')",[req.user.schoolId,q.rows[0].student_id,status==='approved'?'Study task approved':'Study task needs another look',`${q.rows[0].title}${q.rows[0].review_note?`: ${q.rows[0].review_note}`:""}`]);res.json(q.rows[0]);
});
app.get("/api/learning/focus/active",allow("student"),async(req,res)=>{const q=await pool.query(`UPDATE learning_focus_sessions SET active_seconds=active_seconds+LEAST(45,GREATEST(0,EXTRACT(EPOCH FROM (NOW()-last_seen_at))::int)),last_seen_at=NOW() WHERE id=(SELECT id FROM learning_focus_sessions WHERE school_id=$1 AND student_id=$2 AND status='active' AND started_at>=NOW()-INTERVAL '4 hours' ORDER BY started_at DESC LIMIT 1) RETURNING id,subject,topic,task_id,started_at,status,active_seconds,last_seen_at`,[req.user.schoolId,req.user.id]);res.json(q.rows[0]||null);});
app.post("/api/learning/focus/start",allow("student"),async(req,res)=>{
 const subject=String(req.body?.subject||"General").trim().slice(0,100),topic=String(req.body?.topic||"").trim().slice(0,180),taskId=req.body?.taskId?Number(req.body.taskId):null;if(!topic)return res.status(400).json({error:"Enter the topic you are going to study."});if(taskId!==null&&(!Number.isSafeInteger(taskId)||taskId<1))return res.status(400).json({error:"Choose a valid study task."});
 const client=await pool.connect();
 try{
  await client.query("BEGIN");
  // A row lock on the learner serialises simultaneous starts from multiple devices.
  const learner=await client.query("SELECT id FROM users WHERE id=$1 AND school_id=$2 FOR UPDATE",[req.user.id,req.user.schoolId]);
  if(!learner.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"Learner account not found."});}
  if(taskId){const t=await client.query("SELECT id FROM daily_learning_tasks WHERE id=$1 AND school_id=$2 AND student_id=$3 AND status IN ('pending','in_progress','needs_revision') FOR UPDATE",[taskId,req.user.schoolId,req.user.id]);if(!t.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"The selected study task is not available."});}}
  await client.query("UPDATE learning_focus_sessions SET status='abandoned',ended_at=NOW() WHERE school_id=$1 AND student_id=$2 AND status='active' AND started_at<NOW()-INTERVAL '4 hours'",[req.user.schoolId,req.user.id]);
  await client.query("UPDATE learning_focus_sessions SET status='abandoned',ended_at=NOW() WHERE school_id=$1 AND student_id=$2 AND status='active' AND id<>(SELECT id FROM learning_focus_sessions WHERE school_id=$1 AND student_id=$2 AND status='active' ORDER BY started_at DESC,id DESC LIMIT 1)",[req.user.schoolId,req.user.id]);
  const existing=await client.query("UPDATE learning_focus_sessions SET active_seconds=active_seconds+LEAST(45,GREATEST(0,EXTRACT(EPOCH FROM (NOW()-last_seen_at))::int)),last_seen_at=NOW() WHERE id=(SELECT id FROM learning_focus_sessions WHERE school_id=$1 AND student_id=$2 AND status='active' ORDER BY started_at DESC,id DESC LIMIT 1) RETURNING id,subject,topic,started_at,task_id,active_seconds,last_seen_at,status",[req.user.schoolId,req.user.id]);
  if(existing.rowCount){await client.query("COMMIT");return res.json(existing.rows[0]);}
  const q=await client.query("INSERT INTO learning_focus_sessions(school_id,student_id,task_id,subject,topic) VALUES($1,$2,$3,$4,$5) RETURNING id,subject,topic,task_id,started_at,status,active_seconds,last_seen_at",[req.user.schoolId,req.user.id,taskId,subject,topic]);
  if(taskId)await client.query("UPDATE daily_learning_tasks SET status='in_progress' WHERE id=$1 AND school_id=$2 AND student_id=$3 AND status='pending'",[taskId,req.user.schoolId,req.user.id]);
  await client.query("COMMIT");res.status(201).json(q.rows[0]);
 }catch(error){try{await client.query("ROLLBACK");}catch{}throw error;}finally{client.release();}
});
app.post("/api/learning/focus/:id/heartbeat",allow("student"),throttleStudyIntegration(120),async(req,res)=>{
 const q=await pool.query("UPDATE learning_focus_sessions SET active_seconds=active_seconds+LEAST(45,GREATEST(0,EXTRACT(EPOCH FROM (NOW()-last_seen_at))::int)),last_seen_at=NOW() WHERE id=$1 AND school_id=$2 AND student_id=$3 AND status='active' AND started_at>=NOW()-INTERVAL '4 hours' RETURNING id,active_seconds,last_seen_at",[req.params.id,req.user.schoolId,req.user.id]);if(!q.rowCount)return res.status(404).json({error:"This focus session is no longer active. Start a new session to continue."});res.json(q.rows[0]);
});
app.post("/api/learning/focus/:id/finish",allow("student"),async(req,res)=>{
 const q=await pool.query("UPDATE learning_focus_sessions SET active_seconds=active_seconds+LEAST(45,GREATEST(0,EXTRACT(EPOCH FROM (NOW()-last_seen_at))::int)),last_seen_at=NOW(),ended_at=NOW(),duration_seconds=LEAST(14400,GREATEST(60,active_seconds+LEAST(45,GREATEST(0,EXTRACT(EPOCH FROM (NOW()-last_seen_at))::int)))),status='completed' WHERE id=$1 AND school_id=$2 AND student_id=$3 AND status='active' AND started_at>=NOW()-INTERVAL '4 hours' AND active_seconds+LEAST(45,GREATEST(0,EXTRACT(EPOCH FROM (NOW()-last_seen_at))::int))>=60 RETURNING id,subject,topic,task_id,started_at,ended_at,duration_seconds,active_seconds",[req.params.id,req.user.schoolId,req.user.id]);if(!q.rowCount)return res.status(400).json({error:"A focus session must have at least one minute of active study time and no more than four hours before it can be saved."});res.json(q.rows[0]);
});
app.get("/api/learning/profile",async(req,res)=>{
 let sid=req.user.role==='student'?req.user.id:Number(req.query.studentId||req.user.id);if(req.user.role==='student'&&Number(req.query.studentId||sid)!==req.user.id)return res.status(403).json({error:"You can only view your own learning profile."});if(!['student','admin','teacher'].includes(req.user.role))return res.status(403).json({error:"This learning profile is not available to this account."});const localToday=isValidDate(String(req.query.today||""))?String(req.query.today):new Date().toISOString().slice(0,10);const tzOffset=Number.isInteger(Number(req.query.tzOffset))&&Math.abs(Number(req.query.tzOffset))<=840?Number(req.query.tzOffset):0;
 const person=await pool.query("SELECT u.id,u.name,u.email,u.role,u.class_id,c.name AS class_name,s.name AS school_name FROM users u LEFT JOIN classes c ON c.id=u.class_id JOIN schools s ON s.id=u.school_id WHERE u.id=$1 AND u.school_id=$2 AND u.role='student'",[sid,req.user.schoolId]);if(!person.rowCount)return res.status(404).json({error:"Student profile not found in this school."});if(req.user.role==="teacher"){const allowed=await pool.query("SELECT 1 FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 UNION SELECT 1 FROM assignments WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 LIMIT 1",[req.user.schoolId,req.user.id,person.rows[0].class_id]);if(!allowed.rowCount)return res.status(403).json({error:"You can only view students in your assigned classes."});}
 const [grades,subjectGrades,tasks,focus,manual,assignments,scale]=await Promise.all([
  pool.query("SELECT ROUND(AVG(r.score*100/NULLIF(r.max_score,0)),2) AS average,COUNT(*)::int AS assessments,MAX(r.score*100/NULLIF(r.max_score,0)) AS highest FROM exam_results r JOIN examinations e ON e.id=r.exam_id WHERE r.school_id=$1 AND r.student_id=$2 AND e.status='published'",[req.user.schoolId,sid]),
  pool.query("WITH subject_scores AS (SELECT COALESCE(NULLIF(TRIM(a.subject),''),'General') subject,s.score::numeric pct,a.created_at result_date,'assignment'::text source FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE a.school_id=$1 AND s.student_id=$2 AND s.score IS NOT NULL AND s.score>=0 AND s.score<=100 UNION ALL SELECT COALESCE(NULLIF(TRIM(q.subject),''),'General'),qa.score::numeric*100/NULLIF(qa.total,0),qa.completed_at,'quiz'::text FROM quiz_attempts qa JOIN quizzes q ON q.id=qa.quiz_id WHERE q.school_id=$1 AND qa.student_id=$2 AND qa.total>0 AND qa.score>=0 AND qa.score<=qa.total UNION ALL SELECT COALESCE(NULLIF(TRIM(r.subject),''),'General'),r.score*100/NULLIF(r.max_score,0),COALESCE(e.ends_on,e.starts_on)::timestamptz,'examination'::text FROM exam_results r JOIN examinations e ON e.id=r.exam_id WHERE r.school_id=$1 AND r.student_id=$2 AND e.status='published' AND r.max_score>0), subject_exposure AS (SELECT DISTINCT TRIM(subject) subject FROM study_sessions WHERE school_id=$1 AND student_id=$2 AND NULLIF(TRIM(subject),'') IS NOT NULL UNION SELECT DISTINCT TRIM(subject) FROM learning_focus_sessions WHERE school_id=$1 AND student_id=$2 AND NULLIF(TRIM(subject),'') IS NOT NULL UNION SELECT DISTINCT TRIM(m.subject) FROM resource_study_progress rp JOIN materials m ON m.id=rp.material_id AND m.school_id=rp.school_id WHERE rp.school_id=$1 AND rp.student_id=$2 AND NULLIF(TRIM(m.subject),'') IS NOT NULL UNION SELECT DISTINCT TRIM(subject) FROM learning_courses WHERE school_id=$1 AND class_id=(SELECT class_id FROM users WHERE id=$2 AND school_id=$1) AND status='published' AND NULLIF(TRIM(subject),'') IS NOT NULL), subjects AS (SELECT subject FROM subject_scores UNION SELECT subject FROM subject_exposure) SELECT subjects.subject,ROUND(AVG(ss.pct),2) average,COUNT(ss.pct)::int assessments,MAX(ss.result_date) latest_result,COALESCE(json_agg(json_build_object('score',ss.pct,'date',ss.result_date,'source',ss.source) ORDER BY ss.result_date DESC) FILTER(WHERE ss.result_date IS NOT NULL),'[]'::json) evidence FROM subjects LEFT JOIN subject_scores ss ON ss.subject=subjects.subject GROUP BY subjects.subject ORDER BY subjects.subject",[req.user.schoolId,sid]),
  pool.query("SELECT COUNT(*)::int AS total,COUNT(*) FILTER(WHERE status='approved')::int AS approved,COUNT(*) FILTER(WHERE status='submitted')::int AS submitted,COUNT(*) FILTER(WHERE status IN ('pending','in_progress','needs_revision'))::int AS outstanding,COUNT(*) FILTER(WHERE task_date=$3::date)::int AS today_total,COUNT(*) FILTER(WHERE task_date=$3::date AND status='approved')::int AS today_approved FROM daily_learning_tasks WHERE school_id=$1 AND student_id=$2",[req.user.schoolId,sid,localToday]),
  pool.query("SELECT COALESCE(SUM(duration_seconds),0)::int AS seconds,COUNT(*)::int AS sessions,COALESCE(SUM(duration_seconds) FILTER(WHERE started_at>=NOW()-INTERVAL '7 days'),0)::int AS week_seconds,COUNT(*) FILTER(WHERE started_at>=NOW()-INTERVAL '7 days')::int AS week_sessions FROM learning_focus_sessions WHERE school_id=$1 AND student_id=$2 AND status='completed'",[req.user.schoolId,sid]),
  pool.query("SELECT COALESCE(SUM(duration_minutes),0)::int AS minutes,COUNT(*)::int AS sessions FROM study_sessions WHERE school_id=$1 AND student_id=$2",[req.user.schoolId,sid]),
  pool.query("SELECT COUNT(*)::int AS total,COUNT(*) FILTER(WHERE s.submitted_at IS NOT NULL)::int AS submitted,COUNT(*) FILTER(WHERE s.score IS NOT NULL)::int AS graded,ROUND(AVG(s.score),1) AS average FROM assignments a LEFT JOIN submissions s ON s.assignment_id=a.id AND s.student_id=$2 WHERE a.school_id=$1 AND (a.class_id IS NULL OR a.class_id=(SELECT class_id FROM users WHERE id=$2)) AND (a.publish_at IS NULL OR a.publish_at<=NOW())",[req.user.schoolId,sid]),
  pool.query("SELECT grade_code,label,min_percent,max_percent,rank_order FROM school_grade_bands WHERE school_id=$1 ORDER BY rank_order",[req.user.schoolId])
 ]);
 const recent=await pool.query("SELECT id,title,subject,task_date,due_at,status,estimated_minutes,submitted_at,review_note,completion_note FROM daily_learning_tasks WHERE school_id=$1 AND student_id=$2 ORDER BY task_date DESC,created_at DESC LIMIT 12",[req.user.schoolId,sid]);
 const [today,dailyActivity]=await Promise.all([
  pool.query("SELECT id,subject,topic,started_at,ended_at,duration_seconds FROM learning_focus_sessions WHERE school_id=$1 AND student_id=$2 AND status='completed' AND (started_at-($4::int*INTERVAL '1 minute'))::date=$3::date ORDER BY started_at DESC LIMIT 10",[req.user.schoolId,sid,localToday,tzOffset]),
  pool.query(`WITH days AS (SELECT generate_series($3::date-6,$3::date,INTERVAL '1 day')::date AS day), f AS (SELECT (started_at-($4::int*INTERVAL '1 minute'))::date day,COALESCE(SUM(duration_seconds),0)::int seconds FROM learning_focus_sessions WHERE school_id=$1 AND student_id=$2 AND status='completed' AND (started_at-($4::int*INTERVAL '1 minute'))::date>=$3::date-6 GROUP BY (started_at-($4::int*INTERVAL '1 minute'))::date), t AS (SELECT task_date day,COUNT(*)::int total,COUNT(*) FILTER(WHERE status='approved')::int approved FROM daily_learning_tasks WHERE school_id=$1 AND student_id=$2 AND task_date>=$3::date-6 GROUP BY task_date) SELECT days.day,COALESCE(f.seconds,0) seconds,COALESCE(t.total,0) tasks_total,COALESCE(t.approved,0) tasks_approved FROM days LEFT JOIN f USING(day) LEFT JOIN t USING(day) ORDER BY days.day`,[req.user.schoolId,sid,localToday,tzOffset])
 ]);
 const subjectProgress=subjectGrades.rows.map(row=>calculateSubjectMastery(row,scale.rows));
 const overallMastery=calculateOverallMastery(subjectProgress,scale.rows);
 // Store a snapshot only when the state/evidence signature changes; no student records are overwritten.
 for(const sub of subjectProgress){
  await pool.query(`INSERT INTO student_subject_mastery_history(school_id,student_id,subject,grade_code,evidence_status,evidence_average,assessment_count,latest_assessment_at)
   SELECT $1,$2,$3,$4,$5,$6,$7,$8 WHERE NOT EXISTS(
    SELECT 1 FROM student_subject_mastery_history h WHERE h.school_id=$1 AND h.student_id=$2 AND h.subject=$3
    AND h.grade_code IS NOT DISTINCT FROM $4 AND h.evidence_status=$5 AND h.evidence_average IS NOT DISTINCT FROM $6
    AND h.assessment_count=$7 AND h.latest_assessment_at IS NOT DISTINCT FROM $8
   ) ON CONFLICT DO NOTHING`,[req.user.schoolId,sid,sub.subject,sub.grade||sub.historicalGrade,sub.evidenceStatus,sub.currentEvidenceAverage??sub.allTimeAverage,sub.assessments,sub.latest_result]);
 }
 const masteryHistory=await pool.query(`SELECT subject,grade_code,evidence_status,evidence_average,assessment_count,latest_assessment_at,recorded_at
  FROM student_subject_mastery_history WHERE school_id=$1 AND student_id=$2
  ORDER BY recorded_at DESC,id DESC LIMIT 30`,[req.user.schoolId,sid]);
 res.json({student:person.rows[0],subjects:subjectProgress,masteryHistory:masteryHistory.rows,achievement:{...overallMastery,highest:grades.rows[0].highest===null?null:Number(grades.rows[0].highest),scaleConfigured:scale.rowCount>0},tasks:tasks.rows[0],focus:{...focus.rows[0],manual_minutes:manual.rows[0].minutes,manual_sessions:manual.rows[0].sessions},assignments:assignments.rows[0],gradeScale:scale.rows,recentTasks:recent.rows,todaySessions:today.rows,dailyActivity:dailyActivity.rows});
});

app.get("/api/classes",async(req,res)=>{
  const q=await pool.query("SELECT c.*,count(u.id)::int AS student_count FROM classes c LEFT JOIN users u ON u.class_id=c.id AND u.school_id=c.school_id AND u.role='student' WHERE c.school_id=$1 AND ($2::text<>'teacher' OR c.id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$3 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$3)) AND ($2::text<>'student' OR c.id=(SELECT class_id FROM users WHERE id=$3 AND school_id=$1 AND role='student')) AND ($2::text<>'parent' OR c.id IN (SELECT child.class_id FROM guardian_links gl JOIN users child ON child.id=gl.student_id AND child.school_id=gl.school_id AND child.role='student' WHERE gl.school_id=$1 AND gl.parent_id=$3 AND gl.verified=TRUE)) GROUP BY c.id ORDER BY c.name",[req.user.schoolId,req.user.role,req.user.id]);res.json(q.rows);
});
app.post("/api/classes",allow("admin"),async(req,res)=>{
  const rawName=req.body?.name,rawYearGroup=req.body?.yearGroup;
  if(typeof rawName!=="string"||!rawName.trim()||rawName.trim().length>100)return res.status(400).json({error:"Enter a class name between 1 and 100 characters."});
  if(rawYearGroup!==undefined&&rawYearGroup!==null&&typeof rawYearGroup!=="string")return res.status(400).json({error:"Year group must be text."});
  const name=rawName.trim(),yearGroup=String(rawYearGroup||"").trim();
  if(yearGroup.length>60)return res.status(400).json({error:"Year group must be 60 characters or fewer."});
  // Serialize class-name checks per school so two simultaneous requests cannot
  // both pass the duplicate check and create the same class name.
  const client=await pool.connect();
  try{
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(74130,$1::int)",[req.user.schoolId]);
    const duplicate=await client.query("SELECT 1 FROM classes WHERE school_id=$1 AND LOWER(name)=LOWER($2) LIMIT 1",[req.user.schoolId,name]);
    if(duplicate.rowCount){await client.query("ROLLBACK");return res.status(409).json({error:"A class with that name already exists in this school."});}
    const q=await client.query("INSERT INTO classes(school_id,name,year_group) VALUES($1,$2,$3) RETURNING *",[req.user.schoolId,name,yearGroup||null]);
    await client.query("COMMIT");res.status(201).json(q.rows[0]);
  }catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
});
app.get("/api/users",allow("admin","teacher"),async(req,res)=>{
  const role=req.query.role;const params=[req.user.schoolId];let where="school_id=$1";
  if(req.user.role==="teacher"){params.push("student");params.push(req.user.id);where+=` AND role=$2 AND class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$3 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$3)`;}
  else if(role){params.push(role);where+=` AND role=$${params.length}`;}
  const q=await pool.query(`SELECT id,name,email,role,class_id,created_at FROM users WHERE ${where} ORDER BY name`,params);res.json(q.rows);
});
app.post("/api/users",allow("admin"),async(req,res)=>{
  const {name,email,password,role}=req.body||{};const rawClassId=req.body?.classId;
  const classId=rawClassId===undefined||rawClassId===null||rawClassId===""?null:(typeof rawClassId==="number"?rawClassId:(typeof rawClassId==="string"&&/^\d+$/.test(rawClassId)?Number(rawClassId):NaN));
  if(typeof name!=="string"||!name.trim()||name.trim().length>120||typeof email!=="string"||!/^\S+@\S+\.\S+$/.test(email.trim())||email.trim().length>254||typeof password!=="string"||password.length<8||password.length>200||!["teacher","student","parent"].includes(role))return res.status(400).json({error:"Provide a valid name, email, password (8–200 characters) and account role."});
  if(classId!==null&&!Number.isSafeInteger(classId))return res.status(400).json({error:"Choose a valid class."});
  if(classId!==null){const c=await pool.query("SELECT id FROM classes WHERE id=$1 AND school_id=$2",[classId,req.user.schoolId]);if(!c.rowCount)return res.status(400).json({error:"Choose a class belonging to this school."});}
  try{const hash=await bcrypt.hash(password,12);const q=await pool.query("INSERT INTO users(school_id,name,email,password_hash,role,class_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,name,email,role,class_id",[req.user.schoolId,name.trim(),email.trim().toLowerCase(),hash,role,classId]);res.status(201).json(q.rows[0]);}
  catch(e){res.status(400).json({error:e.code==="23505"?"That email is already registered in this school.":"Could not create account."});}
});
app.get("/api/assignments",async(req,res)=>{
  if(req.user.role==="parent")return res.status(403).json({error:"Use the verified Parent Portal to view linked students’ assignments."});
  const q=await pool.query(`SELECT a.*,c.name AS class_name,u.name AS teacher_name,
    (SELECT score FROM submissions s WHERE s.assignment_id=a.id AND s.student_id=$2) AS my_score,
    (SELECT feedback FROM submissions s WHERE s.assignment_id=a.id AND s.student_id=$2) AS my_feedback,
    (SELECT submitted_at FROM submissions s WHERE s.assignment_id=a.id AND s.student_id=$2) AS submitted_at,
    (SELECT COALESCE(json_agg(json_build_object('submitted_at',h.submitted_at,'score',h.score,'feedback',h.feedback) ORDER BY h.submitted_at DESC),'[]'::json)
      FROM submissions s JOIN submission_attempt_history h ON h.submission_id=s.id WHERE s.assignment_id=a.id AND s.student_id=$2) AS submission_history
    FROM assignments a LEFT JOIN classes c ON c.id=a.class_id AND c.school_id=a.school_id JOIN users u ON u.id=a.teacher_id AND u.school_id=a.school_id
    WHERE a.school_id=$1 AND ($3::boolean OR a.publish_at IS NULL OR a.publish_at<=NOW()) AND ($3::boolean OR a.class_id IS NULL OR a.class_id=(SELECT class_id FROM users WHERE id=$2)) AND ($4::text<>'teacher' OR a.teacher_id=$5 OR a.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$5 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$5))
    ORDER BY a.created_at DESC`,[req.user.schoolId,req.user.id,req.user.role!=="student",req.user.role,req.user.id]);res.json(q.rows);
});
app.post("/api/assignments",allow("admin","teacher"),async(req,res)=>{
  const {title,subject,instructions,classId,dueAt,publishAt}=req.body||{};
  if(!title||!subject||!instructions)return res.status(400).json({error:"Title, subject and instructions are required."});
  if(req.user.role==="teacher"&&!classId)return res.status(400).json({error:"Choose one of your assigned classes."});if(classId){const c=await pool.query("SELECT id FROM classes WHERE id=$1 AND school_id=$2",[classId,req.user.schoolId]);if(!c.rowCount)return res.status(400).json({error:"Invalid class."});if(req.user.role==="teacher"){const a=await pool.query("SELECT 1 FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 UNION SELECT 1 FROM assignments WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 LIMIT 1",[req.user.schoolId,req.user.id,classId]);if(!a.rowCount)return res.status(403).json({error:"You can only assign work to your assigned classes."});}}
  const q=await pool.query("INSERT INTO assignments(school_id,teacher_id,class_id,title,subject,instructions,due_at,publish_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *",[req.user.schoolId,req.user.id,classId||null,title,subject,instructions,dueAt||null,publishAt||null]);
  if(!publishAt||new Date(publishAt)<=new Date()) await notifySafely("new assignment",`INSERT INTO user_notifications(school_id,user_id,title,body,category,link) SELECT $1,id,$2,$3,'assignment','/assignments' FROM users WHERE school_id=$1 AND role='student' AND ($4::int IS NULL OR class_id=$4)`,[req.user.schoolId,`New assignment: ${title}`,`${subject} has a new assignment from ${req.user.name||'your teacher'}.`,classId||null]);
  res.status(201).json(q.rows[0]);
});
app.post("/api/assignments/:id/submit",allow("student"),async(req,res)=>{
  const {answer}=req.body||{};if(typeof answer!=="string"||!answer.trim()||answer.length>20000)return res.status(400).json({error:"Write an answer (up to 20,000 characters) before submitting."});const a=await pool.query("SELECT id FROM assignments WHERE id=$1 AND school_id=$2 AND (publish_at IS NULL OR publish_at<=NOW()) AND (class_id IS NULL OR class_id=(SELECT class_id FROM users WHERE id=$3))",[req.params.id,req.user.schoolId,req.user.id]);
  if(!a.rowCount)return res.status(404).json({error:"Assignment not found."});
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const q=await client.query(`INSERT INTO submissions(assignment_id,student_id,answer) VALUES($1,$2,$3)
      ON CONFLICT(assignment_id,student_id) DO UPDATE SET answer=EXCLUDED.answer,submitted_at=NOW(),score=NULL,feedback=NULL
      RETURNING *`,[a.rows[0].id,req.user.id,answer]);
    const saved=q.rows[0];
    await client.query(`INSERT INTO submission_attempt_history(submission_id,student_id,answer,file_name,score,feedback,submitted_at)
      VALUES($1,$2,$3,$4,$5,$6,$7)`,[saved.id,req.user.id,saved.answer,saved.file_name,saved.score,saved.feedback,saved.submitted_at]);
    await client.query("COMMIT");
    res.status(201).json(saved);
  } catch(error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
});
app.get("/api/quizzes",async(req,res)=>{
  if(req.user.role==="parent")return res.status(403).json({error:"Quizzes are available to students and school staff. Use the Parent Portal for linked student progress."});
  const staff=["admin","teacher"].includes(req.user.role);
  const q=await pool.query(`SELECT q.id,q.title,q.subject,q.instructions,q.questions,q.created_at,c.name AS class_name,
    qa.score AS my_score,qa.total AS my_total,qa.completed_at,
    (SELECT COALESCE(json_agg(json_build_object('score',h.score,'total',h.total,'completed_at',h.completed_at) ORDER BY h.completed_at DESC),'[]'::json)
      FROM quiz_attempt_history h WHERE h.quiz_id=q.id AND h.student_id=$2) AS my_attempt_history
    FROM quizzes q LEFT JOIN classes c ON c.id=q.class_id AND c.school_id=q.school_id
    LEFT JOIN quiz_attempts qa ON qa.quiz_id=q.id AND qa.student_id=$2
    WHERE q.school_id=$1 AND ($3::boolean OR q.class_id IS NULL OR q.class_id=(SELECT class_id FROM users WHERE id=$2)) AND ($4::text<>'teacher' OR q.teacher_id=$5 OR q.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$5 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$5))
    ORDER BY q.created_at DESC`,[req.user.schoolId,req.user.id,staff,req.user.role,req.user.id]);
  res.json(q.rows.map(row=>({...row,questions:staff?row.questions:row.questions.map(({prompt,options})=>({prompt,options}))})));
});
app.post("/api/quizzes",allow("admin","teacher"),async(req,res)=>{
  const {title,subject,instructions,classId,questions}=req.body||{};
  if(!title?.trim()||!subject?.trim()||!Array.isArray(questions)||questions.length<1||questions.length>30)
    return res.status(400).json({error:"Add a quiz title, subject and between 1 and 30 questions."});
  const clean=[];
  for(const item of questions){
    const options=Array.isArray(item.options)?item.options.map(x=>String(x).trim()).filter(Boolean):[];
    const answerIndex=Number(item.answerIndex);
    if(!item.prompt?.trim()||options.length<2||options.length>6||!Number.isInteger(answerIndex)||answerIndex<0||answerIndex>=options.length)
      return res.status(400).json({error:"Each question needs a prompt, 2–6 options and one correct answer."});
    clean.push({prompt:String(item.prompt).trim(),options,answerIndex});
  }
  if(req.user.role==="teacher"&&!classId)return res.status(400).json({error:"Choose one of your assigned classes."});if(classId){const c=await pool.query("SELECT id FROM classes WHERE id=$1 AND school_id=$2",[classId,req.user.schoolId]);if(!c.rowCount)return res.status(400).json({error:"Invalid class."});if(req.user.role==="teacher"){const a=await pool.query("SELECT 1 FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 UNION SELECT 1 FROM assignments WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 LIMIT 1",[req.user.schoolId,req.user.id,classId]);if(!a.rowCount)return res.status(403).json({error:"You can only create quizzes for your assigned classes."});}}
  const q=await pool.query("INSERT INTO quizzes(school_id,teacher_id,class_id,title,subject,instructions,questions) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb) RETURNING id,title,subject,instructions,class_id,created_at",[req.user.schoolId,req.user.id,classId||null,title.trim(),subject.trim(),instructions||"",JSON.stringify(clean)]);
  res.status(201).json(q.rows[0]);
});
app.post("/api/quizzes/:id/attempt",allow("student"),async(req,res)=>{
  const q=await pool.query("SELECT id,questions FROM quizzes WHERE id=$1 AND school_id=$2 AND (class_id IS NULL OR class_id=(SELECT class_id FROM users WHERE id=$3))",[req.params.id,req.user.schoolId,req.user.id]);
  if(!q.rowCount)return res.status(404).json({error:"Quiz not found."});
  const questions=q.rows[0].questions, answers=Array.isArray(req.body?.answers)?req.body.answers:[];
  if(answers.length!==questions.length)return res.status(400).json({error:"Answer every question before submitting."});
  // Accept only actual option indexes. Coercing null, booleans or malformed
  // values with Number() could accidentally turn invalid answers into option 0.
  if(!answers.every((answer,index)=>Number.isInteger(answer)&&answer>=0&&answer<questions[index].options.length))
    return res.status(400).json({error:"Choose a valid answer for every question."});
  let score=0;questions.forEach((question,i)=>{if(answers[i]===Number(question.answerIndex))score++;});
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const saved=await client.query(`INSERT INTO quiz_attempts(quiz_id,student_id,answers,score,total) VALUES($1,$2,$3::jsonb,$4,$5)
      ON CONFLICT(quiz_id,student_id) DO UPDATE SET answers=EXCLUDED.answers,score=EXCLUDED.score,total=EXCLUDED.total,completed_at=NOW()
      RETURNING score,total,completed_at`,[q.rows[0].id,req.user.id,JSON.stringify(answers),score,questions.length]);
    await client.query(`INSERT INTO quiz_attempt_history(quiz_id,student_id,answers,score,total,completed_at)
      VALUES($1,$2,$3::jsonb,$4,$5,$6)`,[q.rows[0].id,req.user.id,JSON.stringify(answers),score,questions.length,saved.rows[0].completed_at]);
    await client.query("COMMIT");
    res.status(201).json(saved.rows[0]);
  } catch(error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
});
app.get("/api/quiz-results",allow("admin","teacher"),async(req,res)=>{
  const q=await pool.query(`SELECT qa.id,qa.score,qa.total,qa.completed_at,u.name AS student_name,q.title AS quiz_title,q.subject,c.name AS class_name
    FROM quiz_attempts qa JOIN quizzes q ON q.id=qa.quiz_id JOIN users u ON u.id=qa.student_id AND u.school_id=q.school_id AND u.role='student' LEFT JOIN classes c ON c.id=u.class_id AND c.school_id=u.school_id
    WHERE q.school_id=$1 AND ($2::text<>'teacher' OR u.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$3 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$3)) ORDER BY qa.completed_at DESC`,[req.user.schoolId,req.user.role,req.user.id]);res.json(q.rows);
});
app.get("/api/submissions",allow("admin","teacher"),async(req,res)=>{
  const q=await pool.query(`SELECT s.*,u.name AS student_name,a.title AS assignment_title,a.subject FROM submissions s JOIN assignments a ON a.id=s.assignment_id JOIN users u ON u.id=s.student_id WHERE a.school_id=$1 AND ($2::text<>'teacher' OR u.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$3 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$3)) ORDER BY s.submitted_at DESC`,[req.user.schoolId,req.user.role,req.user.id]);res.json(q.rows);
});
app.post("/api/submissions/:id/grade",allow("admin","teacher"),async(req,res)=>{
  const {score,feedback}=req.body||{};const numericScore=Number(score);if(score===undefined||!Number.isFinite(numericScore)||numericScore<0||numericScore>100)return res.status(400).json({error:"Score must be a number between 0 and 100."});
  if(req.user.role==="teacher"){const access=await pool.query("SELECT u.class_id FROM submissions s JOIN assignments a ON a.id=s.assignment_id JOIN users u ON u.id=s.student_id WHERE s.id=$1 AND a.school_id=$2",[req.params.id,req.user.schoolId]);if(!access.rowCount)return res.status(404).json({error:"Submission not found."});const allowed=await pool.query("SELECT 1 FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 UNION SELECT 1 FROM assignments WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 LIMIT 1",[req.user.schoolId,req.user.id,access.rows[0].class_id]);if(!allowed.rowCount)return res.status(403).json({error:"You can only grade submissions from your assigned classes."});}
 const client=await pool.connect();let graded;
 try {
  await client.query("BEGIN");
  const q=await client.query(`UPDATE submissions s SET score=$1,feedback=$2 FROM assignments a WHERE s.assignment_id=a.id AND s.id=$3 AND a.school_id=$4 RETURNING s.*,a.title,a.subject`,[numericScore,String(feedback||"").slice(0,4000),req.params.id,req.user.schoolId]);
  if(q.rowCount){
   graded=q.rows[0];
   await client.query(`UPDATE submission_attempt_history SET score=$1,feedback=$2 WHERE id=(SELECT id FROM submission_attempt_history WHERE submission_id=$3 ORDER BY submitted_at DESC,id DESC LIMIT 1)`,[numericScore,String(feedback||"").slice(0,4000),graded.id]);
  }
  await client.query("COMMIT");
 } catch(error) { await client.query("ROLLBACK"); throw error; }
 finally { client.release(); }
 if(!graded)return res.status(404).json({error:"Submission not found."});
 await notifySafely("graded submission", "INSERT INTO user_notifications(school_id,user_id,title,body,category,link) VALUES($1,$2,$3,$4,'result','/assignments')",[req.user.schoolId,graded.student_id,`Work marked: ${graded.title}`,`Your ${graded.subject} submission has been marked. Score: ${numericScore}%.`]);
 res.json(graded);
});
const materialAccessSql=`(m.uploader_id=$3 OR (m.visibility='public' AND m.moderation_status='approved') OR (m.school_id=$2 AND m.moderation_status='approved' AND (m.visibility='school' OR (m.visibility='class' AND (
 $4='admin' OR m.class_id IS NULL OR m.class_id=(SELECT class_id FROM users WHERE id=$3 AND school_id=$2)
 OR ($4='teacher' AND m.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$2 AND teacher_id=$3 UNION SELECT class_id FROM assignments WHERE school_id=$2 AND teacher_id=$3))
 OR ($4='parent' AND m.class_id IN (SELECT child.class_id FROM guardian_links g JOIN users child ON child.id=g.student_id AND child.school_id=g.school_id AND child.role='student' WHERE g.school_id=$2 AND g.parent_id=$3 AND g.verified=TRUE))
)))))`;
app.get("/api/materials",async(req,res)=>{
  const q=await pool.query(`SELECT m.id,m.school_id,m.title,m.subject,m.original_name,m.stored_name,m.mime_type,m.visibility,m.moderation_status,m.moderation_note,m.created_at,m.updated_at,m.thumbnail_name,(m.thumbnail_name IS NOT NULL) AS has_thumbnail,m.uploader_id,u.name AS uploader_name,u.role AS uploader_role,c.name AS class_name,(ms.user_id IS NOT NULL) AS saved_by_me
    FROM materials m JOIN users u ON u.id=m.uploader_id AND u.school_id=m.school_id LEFT JOIN classes c ON c.id=m.class_id AND c.school_id=m.school_id LEFT JOIN material_saves ms ON ms.material_id=m.id AND ms.user_id=$2
    WHERE m.uploader_id=$2
       OR (m.visibility='public' AND m.moderation_status='approved')
       OR (m.school_id=$1 AND m.moderation_status='approved' AND (
            m.visibility='school' OR
            (m.visibility='class' AND (
              $3='admin' OR m.class_id IS NULL OR m.class_id=(SELECT class_id FROM users WHERE id=$2 AND school_id=$1)
              OR ($3='teacher' AND m.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$2))
              OR ($3='parent' AND m.class_id IN (SELECT child.class_id FROM guardian_links g JOIN users child ON child.id=g.student_id AND child.school_id=g.school_id AND child.role='student' WHERE g.school_id=$1 AND g.parent_id=$2 AND g.verified=TRUE))
            ))
          ))
       OR ($3='admin' AND m.school_id=$1 AND m.moderation_status='pending')
    ORDER BY m.created_at DESC`,[req.user.schoolId||null,req.user.id,req.user.role]);
  res.json(q.rows.map(({stored_name,thumbnail_name,...item})=>({...item,file_available:!!stored_name&&fs.existsSync(path.join(uploadDir,stored_name)),thumbnail_available:!!thumbnail_name&&fs.existsSync(path.join(uploadDir,thumbnail_name))})));
});
app.post("/api/materials",upload.fields([{name:"file",maxCount:1},{name:"thumbnail",maxCount:1}]),async(req,res)=>{
  const file=req.files?.file?.[0], thumbnail=req.files?.thumbnail?.[0];
  const cleanup=async()=>{if(file)await fs.promises.unlink(file.path).catch(()=>{});if(thumbnail)await fs.promises.unlink(thumbnail.path).catch(()=>{});};
  if(!file){await cleanup();return res.status(400).json({error:"Choose a file to upload."});}
  if(!await hasExpectedUploadSignature(file)){await cleanup();return res.status(400).json({error:"The uploaded file content does not match its declared file type."});}
  if(thumbnail && !await hasExpectedUploadSignature(thumbnail)){await cleanup();return res.status(400).json({error:"The cover thumbnail must contain a valid JPG, PNG or WebP image."});}
  const {title,subject,classId}=req.body||{};let visibility=String(req.body?.visibility||"private");
  const allowedVisibility=req.user.role==="parent"?["private"]:req.user.role==="student"?["private","school","public"]:["private","class","school","public"];
  if(!allowedVisibility.includes(visibility)){await cleanup();return res.status(400).json({error:"Choose a valid sharing option."});}
  if(!title||!String(title).trim()||!subject||!String(subject).trim()){await cleanup();return res.status(400).json({error:"Title and subject are required."});}
  if(visibility==="school"&&!req.user.schoolId){await cleanup();return res.status(400).json({error:"Connect your account to a school before sharing with school members."});}
  if(visibility==="class"&&!classId){await cleanup();return res.status(400).json({error:"Choose a class before sharing this material."});}
  if(classId){const c=await pool.query("SELECT id FROM classes WHERE id=$1 AND school_id=$2",[classId,req.user.schoolId]);if(!c.rowCount){await cleanup();return res.status(400).json({error:"Invalid class."});}}
  if(visibility==="class"&&req.user.role==="teacher"){
    const assigned=await pool.query("SELECT 1 FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 UNION SELECT 1 FROM assignments WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 LIMIT 1",[req.user.schoolId,req.user.id,classId]);
    if(!assigned.rowCount){await cleanup();return res.status(403).json({error:"You can only share class materials with your assigned classes."});}
  }
  const needsReview=req.user.role==="student"&&visibility!=="private";
  let q;
  try {
    q=await pool.query(`INSERT INTO materials(school_id,uploader_id,class_id,title,subject,original_name,stored_name,mime_type,visibility,thumbnail_name,moderation_status)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      RETURNING id,title,subject,original_name,mime_type,visibility,moderation_status,created_at,(thumbnail_name IS NOT NULL) AS has_thumbnail`,
      [req.user.schoolId||null,req.user.id,visibility==="class"?(classId||null):null,String(title).trim().slice(0,180),String(subject).trim().slice(0,100),file.originalname,file.filename,file.mimetype,visibility,thumbnail?.filename||null,needsReview?"pending":"approved"]);
  } catch (error) {await cleanup();throw error;}
  res.status(201).json(q.rows[0]);
});
app.patch("/api/materials/:id/visibility",async(req,res)=>{
  const visibility=String(req.body?.visibility||"");
  if(req.user.role==="parent"&&visibility!=="private")return res.status(403).json({error:"Parent accounts can keep personal learning materials private."});
  if(!["private","school","public"].includes(visibility))return res.status(400).json({error:"Choose private, school or public visibility."});
  if(visibility==="school"&&!req.user.schoolId)return res.status(400).json({error:"Connect your account to a school before sharing with school members."});
  const needsReview=req.user.role==="student"&&visibility!=="private";
  const q=await pool.query(`UPDATE materials SET visibility=$1,moderation_status=$2,moderated_by=NULL,moderated_at=NULL,moderation_note='',updated_at=NOW()
    WHERE id=$3 AND uploader_id=$4 RETURNING id,visibility,moderation_status,updated_at`,[visibility,needsReview?"pending":"approved",req.params.id,req.user.id]);
  if(!q.rowCount)return res.status(404).json({error:"Your material could not be found."});
  res.json(q.rows[0]);
});
app.post("/api/materials/:id/save",async(req,res)=>{
  const access=await pool.query(`SELECT m.id FROM materials m WHERE m.id=$1 AND ${materialAccessSql}`,[req.params.id,req.user.schoolId||null,req.user.id,req.user.role]);
  if(!access.rowCount)return res.status(404).json({error:"This resource is not available to your account."});
  await pool.query("INSERT INTO material_saves(user_id,material_id) VALUES($1,$2) ON CONFLICT(user_id,material_id) DO NOTHING",[req.user.id,req.params.id]);
  res.status(201).json({saved:true});
});
app.delete("/api/materials/:id/save",async(req,res)=>{
  await pool.query("DELETE FROM material_saves WHERE user_id=$1 AND material_id=$2",[req.user.id,req.params.id]);
  res.json({saved:false});
});
app.delete("/api/materials/:id",async(req,res)=>{
  const q=await pool.query("DELETE FROM materials WHERE id=$1 AND uploader_id=$2 RETURNING stored_name,thumbnail_name",[req.params.id,req.user.id]);
  if(!q.rowCount)return res.status(404).json({error:"Your material could not be found."});
  for(const name of [q.rows[0].stored_name,q.rows[0].thumbnail_name])if(name)await fs.promises.unlink(path.join(uploadDir,name)).catch(()=>{});
  res.json({deleted:true});
});
app.patch("/api/materials/:id/moderation",allow("admin"),async(req,res)=>{
  const decision=req.body?.decision;
  if(!["approve","reject"].includes(decision))return res.status(400).json({error:"Choose approve or reject."});
  const status=decision==="approve"?"approved":"rejected";
  const q=await pool.query(`UPDATE materials SET moderation_status=$1,moderated_by=$2,moderated_at=NOW(),moderation_note=$3,updated_at=NOW()
    WHERE id=$4 AND school_id=$5 AND moderation_status IN ('pending','approved') RETURNING id,visibility,moderation_status,moderation_note`,[status,req.user.id,String(req.body?.note||"").slice(0,500),req.params.id,req.user.schoolId]);
  if(!q.rowCount)return res.status(404).json({error:"Pending material not found in your school."});
  res.json(q.rows[0]);
});
app.get("/api/materials/:id/thumbnail",async(req,res)=>{
  const q=await pool.query(`SELECT m.thumbnail_name,m.stored_name,m.mime_type FROM materials m WHERE m.id=$1 AND ${materialAccessSql}`,[req.params.id,req.user.schoolId||null,req.user.id,req.user.role]);
  if(!q.rowCount)return res.status(404).json({error:"File not found or you do not have access."});
  const m=q.rows[0],stored=m.thumbnail_name || (m.mime_type.startsWith("image/")?m.stored_name:null);
  if(!stored)return res.status(404).json({error:"No cover thumbnail is available."});
  const file=path.join(uploadDir,stored);if(!fs.existsSync(file))return res.status(404).json({error:"Thumbnail is no longer available."});
  res.setHeader("Cache-Control","private, max-age=3600");res.setHeader("X-Content-Type-Options","nosniff");res.sendFile(file);
});
app.get("/api/materials/:id/view",async(req,res)=>{
  const q=await pool.query(`SELECT m.* FROM materials m WHERE m.id=$1 AND ${materialAccessSql}`,[req.params.id,req.user.schoolId||null,req.user.id,req.user.role]);
  if(!q.rowCount)return res.status(404).json({error:"File not found or you do not have access."});
  const m=q.rows[0],file=path.join(uploadDir,m.stored_name);if(!m.stored_name||!fs.existsSync(file))return res.status(404).json({error:"File is no longer available."});
  res.setHeader("Content-Disposition",`inline; filename*=UTF-8''${encodeURIComponent(m.original_name)}`);
  res.setHeader("X-Content-Type-Options","nosniff");res.type(m.mime_type);res.sendFile(file);
});
app.get("/api/materials/:id/download",async(req,res)=>{
  const q=await pool.query(`SELECT m.* FROM materials m WHERE m.id=$1 AND ${materialAccessSql}`,[req.params.id,req.user.schoolId||null,req.user.id,req.user.role]);
  if(!q.rowCount)return res.status(404).json({error:"File not found or you do not have access."});
  const m=q.rows[0],file=path.join(uploadDir,m.stored_name);if(!m.stored_name||!fs.existsSync(file))return res.status(404).json({error:"File is no longer available."});
  res.download(file,m.original_name);
});
app.post("/api/materials/:id/report",async(req,res)=>{
  const reason=String(req.body?.reason||"").trim();const details=String(req.body?.details||"").trim();
  if(!reason||reason.length>120)return res.status(400).json({error:"Choose a reason for reporting this resource."});
  const access=await pool.query(`SELECT m.id,m.uploader_id FROM materials m WHERE m.id=$1 AND ${materialAccessSql}`,[req.params.id,req.user.schoolId||null,req.user.id,req.user.role]);
  if(!access.rowCount)return res.status(404).json({error:"This resource is not available to your account."});
  if(Number(access.rows[0].uploader_id)===Number(req.user.id))return res.status(400).json({error:"You cannot report your own resource."});
  await pool.query(`INSERT INTO material_reports(material_id,reporter_id,reason,details) VALUES($1,$2,$3,$4)
    ON CONFLICT(material_id,reporter_id) DO UPDATE SET reason=EXCLUDED.reason,details=EXCLUDED.details,status='pending',reviewed_by=NULL,reviewed_at=NULL,created_at=NOW()`,[req.params.id,req.user.id,reason,details.slice(0,1000)]);
  res.status(201).json({reported:true});
});
app.get("/api/material-reports",allow("admin"),async(req,res)=>{
  const q=await pool.query(`SELECT r.id,r.material_id,r.reason,r.details,r.status,r.created_at,m.title,m.subject,m.visibility,u.name AS reporter_name,owner.name AS uploader_name
    FROM material_reports r JOIN materials m ON m.id=r.material_id JOIN users u ON u.id=r.reporter_id JOIN users owner ON owner.id=m.uploader_id
    WHERE m.school_id=$1 ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END,r.created_at DESC LIMIT 200`,[req.user.schoolId]);
  res.json(q.rows);
});
app.patch("/api/material-reports/:id",allow("admin"),async(req,res)=>{
  const status=req.body?.status;if(!["reviewed","dismissed"].includes(status))return res.status(400).json({error:"Choose reviewed or dismissed."});
  const q=await pool.query(`UPDATE material_reports r SET status=$1,reviewed_by=$2,reviewed_at=NOW() FROM materials m
    WHERE r.material_id=m.id AND r.id=$3 AND m.school_id=$4 RETURNING r.id,r.status`,[status,req.user.id,req.params.id,req.user.schoolId]);
  if(!q.rowCount)return res.status(404).json({error:"Report not found in your school."});res.json(q.rows[0]);
});
// Membership applications are private to each school's administrator.
app.get("/api/membership-requests",allow("admin"),async(req,res)=>{
 const q=await pool.query(`SELECT id,full_name,email,relationship,message,status,created_at,reviewed_at FROM membership_requests WHERE school_id=$1 ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END,created_at DESC LIMIT 200`,[req.user.schoolId]);res.json(q.rows);
});
app.post("/api/membership-requests/:id/review",allow("admin"),async(req,res)=>{
 const decision=req.body?.decision;
 if(!['approve','reject'].includes(decision))return res.status(400).json({error:"Choose approve or reject."});
 const client=await pool.connect();
 try{
  await client.query("BEGIN");
  // Applications that move an existing account between schools must be
  // serialised by user before locking the request row. This prevents two
  // schools approving different pending requests for the same account.
  const candidate=await client.query("SELECT existing_user_id FROM membership_requests WHERE id=$1 AND school_id=$2",[req.params.id,req.user.schoolId]);
  if(!candidate.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"Application not found."});}
  if(candidate.rows[0].existing_user_id!==null)await client.query("SELECT pg_advisory_xact_lock(74129,$1::int)",[candidate.rows[0].existing_user_id]);
  const r=await client.query("SELECT * FROM membership_requests WHERE id=$1 AND school_id=$2 FOR UPDATE",[feeId,req.user.schoolId]);
  if(!r.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"Application not found."});}
  const application=r.rows[0];
  if(application.status!=='pending'){await client.query("ROLLBACK");return res.status(409).json({error:"This application has already been reviewed."});}
  if(decision==='approve'){
   const role=application.relationship==='staff'?'teacher':application.relationship;
   if(application.existing_user_id){
    const moved=await client.query("UPDATE users SET school_id=$1,role=$2,class_id=NULL WHERE id=$3 AND school_id<>$1 RETURNING id",[req.user.schoolId,role,application.existing_user_id]);
    if(!moved.rowCount){await client.query("ROLLBACK");return res.status(409).json({error:"This account could not be connected. Ask the user to sign in and submit a new request."});}
    // One account belongs to one school in the current data model. Once one
    // school approves the move, close its other outstanding move requests.
    await client.query("UPDATE membership_requests SET status='rejected',reviewed_by=$1,reviewed_at=NOW() WHERE existing_user_id=$2 AND id<>$3 AND status='pending'",[req.user.id,application.existing_user_id,application.id]);
   }else{
    const created=await client.query(`INSERT INTO users(school_id,name,email,password_hash,role) VALUES($1,$2,$3,$4,$5)
     ON CONFLICT(school_id,email) DO NOTHING RETURNING id`,[req.user.schoolId,application.full_name,application.email,application.password_hash,role]);
    if(!created.rowCount){await client.query("ROLLBACK");return res.status(409).json({error:"An account with this email already exists. The application was not approved."});}
   }
  }
  await client.query("UPDATE membership_requests SET status=$1,reviewed_by=$2,reviewed_at=NOW() WHERE id=$3",[decision==='approve'?'approved':'rejected',req.user.id,application.id]);
  await client.query("COMMIT");res.json({success:true,status:decision==='approve'?'approved':'rejected'});
 }catch(e){await client.query("ROLLBACK");res.status(400).json({error:"Could not review this application."});}finally{client.release();}
});

// School community: every query is scoped to the authenticated school.
app.get("/api/community/profile",async(req,res)=>{
 const q=await pool.query("SELECT id,name,slug,email,description,location,phone,website,education_level,school_type,student_population,onboarding_priority,programmes,facilities,admissions,achievements,cover_url,logo_file,is_public,created_at FROM schools WHERE id=$1",[req.user.schoolId]);
 const school=q.rows[0]||{};school.logo_url=school.logo_file?schoolLogoMediaUrl(school.logo_file,req.user.schoolId):"";delete school.logo_file;res.json(school);
});
app.patch("/api/community/profile",allow("admin"),async(req,res)=>{
 const body=req.body||{};const {description,location,phone,website,programmes,facilities,admissions,achievements}=body;const educationLevel=body.educationLevel??body.education_level;const coverUrl=body.coverUrl??body.cover_url;const isPublic=body.isPublic??body.is_public;
 const publicFlag=isPublic===undefined?null:isPublic;
 if(publicFlag!==null&&typeof publicFlag!=="boolean")return res.status(400).json({error:"Choose whether the school profile is public or private."});
 const q=await pool.query("UPDATE schools SET description=$1,location=$2,phone=$3,website=$4,education_level=$5,programmes=$6,facilities=$7,admissions=$8,achievements=$9,cover_url=$10,is_public=COALESCE($11,is_public) WHERE id=$12 RETURNING id,name,slug,email,description,location,phone,website,education_level,programmes,facilities,admissions,achievements,cover_url,logo_file,is_public",[String(description||"").slice(0,2000),String(location||"").slice(0,180),String(phone||"").slice(0,80),String(website||"").slice(0,240),String(educationLevel||"").slice(0,120),String(programmes||"").slice(0,2000),String(facilities||"").slice(0,2000),String(admissions||"").slice(0,2000),String(achievements||"").slice(0,2000),String(coverUrl||"").slice(0,500),publicFlag,req.user.schoolId]);
 const school=q.rows[0];school.logo_url=school.logo_file?schoolLogoMediaUrl(school.logo_file,req.user.schoolId):"";delete school.logo_file;res.json(school);
});
app.get("/api/community/posts/:id/comments",async(req,res)=>{
 const post=await pool.query("SELECT id,group_id,destination_type FROM community_posts WHERE id=$1 AND school_id=$2 AND removed_at IS NULL AND (audience='school' OR $3='admin' OR audience='staff' AND $3='teacher' OR audience='students' AND $3='student' OR audience='parents' AND $3='parent') AND (scheduled_at IS NULL OR scheduled_at<=NOW())",[req.params.id,req.user.schoolId,req.user.role]);
 if(!post.rowCount)return res.status(404).json({error:"Post not found or not available to your account."});
 if(post.rows[0].destination_type==='group'){const m=await pool.query('SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2',[post.rows[0].group_id,req.user.id]);if(!m.rowCount)return res.status(403).json({error:'Join this group to interact with its posts.'});}
 const q=await pool.query("SELECT c.id,c.body,c.created_at,c.updated_at,c.author_id,u.name AS author_name,u.role AS author_role FROM community_post_comments c JOIN users u ON u.id=c.author_id WHERE c.post_id=$1 AND c.school_id=$2 ORDER BY c.created_at ASC LIMIT 100",[req.params.id,req.user.schoolId]);res.json(q.rows);
});
app.post("/api/community/posts/:id/comments",async(req,res)=>{
 const body=String(req.body?.body||'').trim();if(!body||body.length>2000)return res.status(400).json({error:"Write a comment of up to 2,000 characters."});
 const post=await pool.query("SELECT id,author_id,group_id,destination_type FROM community_posts WHERE id=$1 AND school_id=$2 AND removed_at IS NULL AND (audience='school' OR $3='admin' OR audience='staff' AND $3='teacher' OR audience='students' AND $3='student' OR audience='parents' AND $3='parent') AND (scheduled_at IS NULL OR scheduled_at<=NOW())",[req.params.id,req.user.schoolId,req.user.role]);
 if(!post.rowCount)return res.status(404).json({error:"Post not found or not available to your account."});
 if(post.rows[0].destination_type==='group'){const m=await pool.query('SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2',[post.rows[0].group_id,req.user.id]);if(!m.rowCount)return res.status(403).json({error:'Join this group to interact with its posts.'});}
 const q=await pool.query("INSERT INTO community_post_comments(post_id,school_id,author_id,body) VALUES($1,$2,$3,$4) RETURNING id,body,created_at,updated_at,author_id",[req.params.id,req.user.schoolId,req.user.id,body]);
 if(Number(post.rows[0].author_id)!==Number(req.user.id))await pool.query("INSERT INTO user_notifications(school_id,user_id,title,body,category,link) VALUES($1,$2,$3,$4,'community_comment','School Community')",[req.user.schoolId,`New comment from ${req.user.name}`,body.slice(0,180),post.rows[0].author_id]).catch(()=>{});
 res.status(201).json({...q.rows[0],author_name:req.user.name,author_role:req.user.role});
});
app.post("/api/community/posts/:id/reaction",async(req,res)=>{
 const reaction=String(req.body?.reaction||'like');if(!['like','insightful','helpful'].includes(reaction))return res.status(400).json({error:"Choose a valid reaction."});
 const post=await pool.query("SELECT id,group_id,destination_type FROM community_posts WHERE id=$1 AND school_id=$2 AND removed_at IS NULL AND (audience='school' OR $3='admin' OR audience='staff' AND $3='teacher' OR audience='students' AND $3='student' OR audience='parents' AND $3='parent') AND (scheduled_at IS NULL OR scheduled_at<=NOW())",[req.params.id,req.user.schoolId,req.user.role]);
 if(!post.rowCount)return res.status(404).json({error:"Post not found or not available to your account."});
 if(post.rows[0].destination_type==='group'){const m=await pool.query('SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2',[post.rows[0].group_id,req.user.id]);if(!m.rowCount)return res.status(403).json({error:'Join this group to interact with its posts.'});}
 const existing=await pool.query("SELECT reaction FROM community_post_reactions WHERE post_id=$1 AND user_id=$2",[req.params.id,req.user.id]);
 if(existing.rowCount&&existing.rows[0].reaction===reaction)await pool.query("DELETE FROM community_post_reactions WHERE post_id=$1 AND user_id=$2",[req.params.id,req.user.id]);
 else await pool.query("INSERT INTO community_post_reactions(post_id,user_id,reaction) VALUES($1,$2,$3) ON CONFLICT(post_id,user_id) DO UPDATE SET reaction=EXCLUDED.reaction,created_at=NOW()",[req.params.id,req.user.id,reaction]);
 const q=await pool.query("SELECT COUNT(*)::int AS count,BOOL_OR(user_id=$2) AS reacted,COUNT(*) FILTER(WHERE reaction='insightful')::int AS insightful,COUNT(*) FILTER(WHERE reaction='helpful')::int AS helpful FROM community_post_reactions WHERE post_id=$1",[req.params.id,req.user.id]);res.json(q.rows[0]);
});

app.get("/api/discover",async(req,res)=>{
 const type=String(req.query.type||"all"),term=String(req.query.q||"").trim().slice(0,100),like=`%${term}%`,schoolId=req.user.schoolId,userId=req.user.id;
 const allowed=["all","friends","posts","schools","teachers","groups","notes"];
 if(!allowed.includes(type))return res.status(400).json({error:"Choose a valid discovery category."});
 const wants=t=>type==="all"||type===t;
 const results={friends:[],posts:[],schools:[],teachers:[],groups:[],notes:[]};
 const jobs=[];
 if(wants("friends"))jobs.push(pool.query(`SELECT id,name,role,class_id,avatar_file FROM users WHERE school_id=$1 AND id<>$2 AND role='student' AND ($3='' OR name ILIKE $4 OR email ILIKE $4)
   AND ($5::text<>'parent' OR id IN (SELECT g.student_id FROM guardian_links g JOIN users child ON child.id=g.student_id AND child.school_id=g.school_id AND child.role='student' WHERE g.school_id=$1 AND g.parent_id=$2 AND g.verified=TRUE))
   AND ($5::text<>'teacher' OR class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$2))
   AND ($5::text<>'student' OR class_id=(SELECT class_id FROM users WHERE id=$2 AND school_id=$1))
   ORDER BY name LIMIT 30`,[schoolId,userId,term,like,req.user.role]).then(q=>{results.friends=q.rows.map(x=>({...x,avatar_url:x.avatar_file?avatarMediaUrl(x.avatar_file,schoolId):""}))}));
 if(wants("teachers"))jobs.push(pool.query(`SELECT id,name,role,avatar_file FROM users WHERE school_id=$1 AND role IN ('teacher','admin') AND ($2='' OR name ILIKE $3 OR email ILIKE $3) ORDER BY role,name LIMIT 30`,[schoolId,term,like]).then(q=>{results.teachers=q.rows.map(x=>({...x,avatar_url:x.avatar_file?avatarMediaUrl(x.avatar_file,schoolId):""}))}));
 if(wants("posts"))jobs.push(pool.query(`SELECT p.id,p.author_id,p.body,p.image_data,p.background_style,p.audience,p.destination_type,p.group_id,p.created_at,p.updated_at,u.name AS author_name,u.role AS author_role,COALESCE(rx.reaction_count,0)::int AS reaction_count,COALESCE(cx.comment_count,0)::int AS comment_count,COALESCE(rx.reacted,FALSE) AS reacted FROM community_posts p JOIN users u ON u.id=p.author_id LEFT JOIN LATERAL (SELECT COUNT(*) AS reaction_count,BOOL_OR(user_id=$5) AS reacted FROM community_post_reactions WHERE post_id=p.id) rx ON TRUE LEFT JOIN LATERAL (SELECT COUNT(*) AS comment_count FROM community_post_comments WHERE post_id=p.id AND school_id=$1) cx ON TRUE WHERE p.school_id=$1 AND p.destination_type='discover' AND p.removed_at IS NULL AND (p.audience='school' OR $2='admin' OR p.audience='staff' AND $2='teacher' OR p.audience='students' AND $2='student' OR p.audience='parents' AND $2='parent') AND (p.scheduled_at IS NULL OR p.scheduled_at<=NOW()) AND ($3='' OR p.body ILIKE $4 OR u.name ILIKE $4) ORDER BY p.created_at DESC LIMIT 30`,[schoolId,req.user.role,term,like,userId]).then(q=>{results.posts=q.rows}));
 if(wants("groups"))jobs.push(pool.query(`SELECT g.id,g.name,g.description,g.group_type,g.created_at,u.name AS creator_name,COUNT(gm.user_id)::int AS member_count,EXISTS(SELECT 1 FROM group_members mine WHERE mine.group_id=g.id AND mine.user_id=$2) AS joined FROM school_groups g JOIN users u ON u.id=g.created_by LEFT JOIN group_members gm ON gm.group_id=g.id WHERE g.school_id=$1 AND ($3='' OR g.name ILIKE $4 OR g.description ILIKE $4) GROUP BY g.id,u.name ORDER BY g.created_at DESC LIMIT 30`,[schoolId,userId,term,like]).then(q=>{results.groups=q.rows}));
 if(wants("notes"))jobs.push(pool.query(`SELECT m.id,m.title,m.subject,m.original_name,m.mime_type,m.visibility,m.moderation_status,u.name AS uploader_name FROM materials m JOIN users u ON u.id=m.uploader_id WHERE (m.uploader_id=$2 OR (m.school_id=$1 AND m.moderation_status='approved' AND (m.visibility='school' OR m.visibility='public' OR (m.visibility='class' AND (
   m.class_id IS NULL OR m.class_id=(SELECT class_id FROM users WHERE id=$2 AND school_id=$1) OR $5='admin'
   OR ($5='teacher' AND m.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$2))
   OR ($5='parent' AND m.class_id IN (SELECT child.class_id FROM guardian_links g JOIN users child ON child.id=g.student_id AND child.school_id=g.school_id AND child.role='student' WHERE g.school_id=$1 AND g.parent_id=$2 AND g.verified=TRUE))
 ))))) AND ($3='' OR m.title ILIKE $4 OR m.subject ILIKE $4 OR m.original_name ILIKE $4) ORDER BY m.created_at DESC LIMIT 30`,[schoolId,userId,term,like,req.user.role]).then(q=>{results.notes=q.rows}));
 if(wants("schools"))jobs.push(pool.query(`SELECT id,name,slug,description,location,education_level,cover_url,CASE WHEN logo_file <> '' THEN '/api/public/school-logo/'||logo_file ELSE '' END AS logo_url FROM schools WHERE is_public=TRUE AND ($1='' OR name ILIKE $2 OR location ILIKE $2 OR description ILIKE $2) ORDER BY name LIMIT 30`,[term,like]).then(q=>{results.schools=q.rows}));
 await Promise.all(jobs);res.json({type,query:term,results});
});

app.get("/api/community/posts",async(req,res)=>{
 const q=await pool.query(`SELECT p.id,p.author_id,p.body,p.image_data,p.background_style,p.audience,p.category,p.scheduled_at,p.pinned,p.destination_type,p.group_id,p.created_at,p.updated_at,u.name AS author_name,u.role AS author_role,
 COALESCE(rx.reaction_count,0)::int AS reaction_count,COALESCE(cx.comment_count,0)::int AS comment_count,COALESCE(rx.reacted,FALSE) AS reacted
 FROM community_posts p JOIN users u ON u.id=p.author_id
 LEFT JOIN LATERAL (SELECT COUNT(*) AS reaction_count,BOOL_OR(user_id=$3) AS reacted FROM community_post_reactions WHERE post_id=p.id) rx ON TRUE
 LEFT JOIN LATERAL (SELECT COUNT(*) AS comment_count FROM community_post_comments WHERE post_id=p.id AND school_id=$1) cx ON TRUE
 WHERE p.school_id=$1 AND p.destination_type='school' AND p.removed_at IS NULL AND (p.scheduled_at IS NULL OR p.scheduled_at<=NOW() OR p.author_id=$3)
 AND (p.audience='school' OR $2='admin' OR p.audience='staff' AND $2='teacher' OR p.audience='students' AND $2='student' OR p.audience='parents' AND $2='parent')
 ORDER BY p.pinned DESC,p.created_at DESC LIMIT 100`,[req.user.schoolId,req.user.role,req.user.id]);res.json(q.rows);
});
app.post("/api/community/posts",async(req,res)=>{
 if(req.is("multipart/form-data"))return res.status(415).json({error:"File and video attachments are not enabled for community posts yet."});
 const imageData=String(req.body?.imageData||"");
 const body=String(req.body?.body||"").trim()||(imageData?" ":""),audience=req.body?.audience||"school",category=req.body?.category||"discussion",destinationType=String(req.body?.destinationType||"school"),groupId=req.body?.groupId?Number(req.body.groupId):null;
 const backgroundStyle=['plain','blue','rose','green','lavender','sand'].includes(req.body?.backgroundStyle)?req.body.backgroundStyle:'plain';
 const scheduledAt=req.body?.scheduledAt?new Date(req.body.scheduledAt):null;
 if(imageData && (!/^data:image\/(jpeg|png|webp|gif);base64,/.test(imageData)||imageData.length>5_600_000))return res.status(400).json({error:"Choose a supported image smaller than 4 MB (JPG, PNG, WebP or GIF)."});
 if((!body.trim()&&!imageData)||body.length>5000||!['school','staff','students','parents'].includes(audience)||!['announcement','discussion','question','learning_resource','event'].includes(category)||!['school','discover','group'].includes(destinationType)||(destinationType==='group'&&!Number.isInteger(groupId)))return res.status(400).json({error:"Write a post of up to 5,000 characters and choose valid post settings."});
 if(destinationType==='group'){const member=await pool.query('SELECT 1 FROM school_groups g JOIN group_members gm ON gm.group_id=g.id WHERE g.id=$1 AND g.school_id=$2 AND gm.user_id=$3',[groupId,req.user.schoolId,req.user.id]);if(!member.rowCount)return res.status(403).json({error:'Join this group before publishing a group post.'});}
 if(category==='announcement'&&!['admin','teacher'].includes(req.user.role))return res.status(403).json({error:"Only school administrators and teachers can publish official announcements."});
 if(req.user.role==='student'&&audience!=='school')return res.status(403).json({error:"Students can publish to the whole school community only."});
 if(req.user.role==='parent'&&!['school','parents'].includes(audience))return res.status(403).json({error:"Parents can publish to the school or parent community only."});
 if((scheduledAt||req.body?.pinned)&&!['admin','teacher'].includes(req.user.role))return res.status(403).json({error:"Only school staff can schedule or pin posts."});
 if(scheduledAt&&(!Number.isFinite(scheduledAt.getTime())||scheduledAt.getTime()<Date.now()-60000))return res.status(400).json({error:"Choose a future publication date and time."});
 const q=await pool.query(`INSERT INTO community_posts(school_id,author_id,body,audience,category,scheduled_at,image_data,background_style,destination_type,group_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id,body,image_data,background_style,audience,category,scheduled_at,pinned,destination_type,group_id,created_at,updated_at`,[req.user.schoolId,req.user.id,body,audience,category,scheduledAt,imageData||null,backgroundStyle,destinationType,groupId]);
 res.status(201).json({...q.rows[0],author_id:req.user.id,author_name:req.user.name,author_role:req.user.role});
});
app.patch("/api/community/posts/:id",async(req,res)=>{
 const body=String(req.body?.body||"").trim(),audience=String(req.body?.audience||"school"),category=String(req.body?.category||"discussion");
 if(!body||body.length>5000||!['school','staff','students','parents'].includes(audience)||!['announcement','discussion','question','learning_resource','event'].includes(category))return res.status(400).json({error:"Write a post of up to 5,000 characters and choose valid post settings."});
 if(req.user.role==='student'&&audience!=='school')return res.status(403).json({error:"Students can publish to the whole school community only."});
 if(req.user.role==='parent'&&!['school','parents'].includes(audience))return res.status(403).json({error:"Parents can publish to the school or parent community only."});
 const q=await pool.query(`UPDATE community_posts SET body=$1,audience=$2,category=$3,updated_at=NOW() WHERE id=$4 AND school_id=$5 AND author_id=$6 RETURNING id,author_id,body,audience,category,scheduled_at,pinned,created_at,updated_at`,[body,audience,category,req.params.id,req.user.schoolId,req.user.id]);
 if(!q.rowCount)return res.status(404).json({error:"Post not found or you do not have permission to edit it."});
 res.json({...q.rows[0],author_name:req.user.name,author_role:req.user.role});
});
app.patch("/api/community/posts/:id/pin",async(req,res)=>{
 if(!['admin','teacher'].includes(req.user.role))return res.status(403).json({error:"Only school staff can pin posts."});
 const q=await pool.query("UPDATE community_posts SET pinned=$1,updated_at=NOW() WHERE id=$2 AND school_id=$3 RETURNING id,pinned",[!!req.body?.pinned,req.params.id,req.user.schoolId]);
 if(!q.rowCount)return res.status(404).json({error:"Post not found."});res.json(q.rows[0]);
});
app.delete("/api/community/posts/:id",async(req,res)=>{
 const q=await pool.query("DELETE FROM community_posts WHERE id=$1 AND school_id=$2 AND author_id=$3 RETURNING id",[req.params.id,req.user.schoolId,req.user.id]);
 if(!q.rowCount)return res.status(404).json({error:"Only the original author can delete this post. Administrators should use moderation removal."});
 res.json({deleted:true,id:q.rows[0].id});
});
app.get("/api/community/groups",async(req,res)=>{
 const q=await pool.query(`SELECT g.id,g.name,g.description,g.group_type,g.created_at,g.created_by,
 u.name AS creator_name,COUNT(gm.user_id)::int AS member_count,
 EXISTS(SELECT 1 FROM group_members mine WHERE mine.group_id=g.id AND mine.user_id=$2) AS joined
 FROM school_groups g JOIN users u ON u.id=g.created_by LEFT JOIN group_members gm ON gm.group_id=g.id
 WHERE g.school_id=$1 GROUP BY g.id,u.name ORDER BY g.created_at DESC`,[req.user.schoolId,req.user.id]);res.json(q.rows);
});
app.post("/api/community/groups",async(req,res)=>{
 const name=String(req.body?.name||"").trim(),description=String(req.body?.description||"").trim(),type=String(req.body?.groupType||"study");
 if(!name||name.length>100||description.length>500||!['community','class','subject','club','study'].includes(type))return res.status(400).json({error:"Enter a group name (up to 100 characters), a short description and a valid group type."});
 const client=await pool.connect();
 try{
  await client.query("BEGIN");
  const q=await client.query("INSERT INTO school_groups(school_id,name,description,group_type,created_by) VALUES($1,$2,$3,$4,$5) RETURNING *",[req.user.schoolId,name,description,type,req.user.id]);
  await client.query("INSERT INTO group_members(group_id,user_id) VALUES($1,$2)",[q.rows[0].id,req.user.id]);
  await client.query("COMMIT");
  res.status(201).json({...q.rows[0],member_count:1,joined:true,creator_name:req.user.name});
 }catch(e){try{await client.query("ROLLBACK");}catch{}if(e.code==='23505')return res.status(409).json({error:"A group with that name already exists."});throw e;}
 finally{client.release();}
});
app.post("/api/community/groups/:id/join",async(req,res)=>{
 const g=await pool.query("SELECT id FROM school_groups WHERE id=$1 AND school_id=$2",[req.params.id,req.user.schoolId]);if(!g.rowCount)return res.status(404).json({error:"Group not found in this school."});
 await pool.query("INSERT INTO group_members(group_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING",[g.rows[0].id,req.user.id]);res.json({joined:true});
});
app.post("/api/community/groups/:id/leave",async(req,res)=>{
 const g=await pool.query("SELECT id,created_by FROM school_groups WHERE id=$1 AND school_id=$2",[req.params.id,req.user.schoolId]);if(!g.rowCount)return res.status(404).json({error:"Group not found."});
 if(Number(g.rows[0].created_by)===Number(req.user.id))return res.status(400).json({error:"The group creator cannot leave their own group. Transfer or delete the group first."});
 await pool.query("DELETE FROM group_members WHERE group_id=$1 AND user_id=$2",[g.rows[0].id,req.user.id]);res.json({left:true});
});
app.get("/api/community/groups/:id/posts",async(req,res)=>{
 const member=await pool.query(`SELECT 1 FROM school_groups g JOIN group_members gm ON gm.group_id=g.id WHERE g.id=$1 AND g.school_id=$2 AND gm.user_id=$3`,[req.params.id,req.user.schoolId,req.user.id]);
 if(!member.rowCount)return res.status(403).json({error:"Join this group to view its posts."});
 const q=await pool.query(`SELECT p.id,p.author_id,p.body,p.image_data,p.background_style,p.category,p.created_at,p.updated_at,u.name AS author_name,u.role AS author_role,
 COALESCE((SELECT COUNT(*) FROM community_post_reactions r WHERE r.post_id=p.id),0)::int AS reaction_count,
 COALESCE((SELECT COUNT(*) FROM community_post_comments c WHERE c.post_id=p.id),0)::int AS comment_count
 FROM community_posts p JOIN users u ON u.id=p.author_id WHERE p.school_id=$1 AND p.group_id=$2 AND p.destination_type='group' AND p.removed_at IS NULL ORDER BY p.created_at DESC LIMIT 100`,[req.user.schoolId,req.params.id]);res.json(q.rows);
});
app.post("/api/community/groups/:id/posts",async(req,res)=>{
 const member=await pool.query(`SELECT g.id FROM school_groups g JOIN group_members gm ON gm.group_id=g.id WHERE g.id=$1 AND g.school_id=$2 AND gm.user_id=$3`,[req.params.id,req.user.schoolId,req.user.id]);
 if(!member.rowCount)return res.status(403).json({error:"Join this group before publishing."});
 const body=String(req.body?.body||'').trim(),imageData=String(req.body?.imageData||''),category=String(req.body?.category||'discussion'),backgroundStyle=['plain','blue','rose','green','lavender','sand'].includes(req.body?.backgroundStyle)?req.body.backgroundStyle:'plain';
 if((!body&&!imageData)||body.length>5000||!['announcement','discussion','question','learning_resource','event'].includes(category))return res.status(400).json({error:'Write a group post of up to 5,000 characters.'});
 if(imageData&&(!/^data:image\/(jpeg|png|webp|gif);base64,/.test(imageData)||imageData.length>5600000))return res.status(400).json({error:'Choose a supported image smaller than 4 MB.'});
 const q=await pool.query(`INSERT INTO community_posts(school_id,author_id,body,audience,category,image_data,background_style,destination_type,group_id) VALUES($1,$2,$3,'school',$4,$5,$6,'group',$7) RETURNING id,author_id,body,image_data,background_style,category,created_at,updated_at`,[req.user.schoolId,req.user.id,body||' ',category,imageData||null,backgroundStyle,req.params.id]);
 res.status(201).json({...q.rows[0],author_name:req.user.name,author_role:req.user.role});
});
app.post("/api/community/posts/:id/moderate-remove",allow("admin"),async(req,res)=>{
 const reason=String(req.body?.reason||'').trim().slice(0,500);if(!reason)return res.status(400).json({error:'Provide a moderation reason.'});
 const client=await pool.connect();try{await client.query('BEGIN');const q=await client.query(`UPDATE community_posts SET removed_at=NOW(),removed_by=$1,removal_reason=$2,updated_at=NOW() WHERE id=$3 AND school_id=$4 AND removed_at IS NULL RETURNING id`,[req.user.id,reason,req.params.id,req.user.schoolId]);if(!q.rowCount){await client.query('ROLLBACK');return res.status(404).json({error:'Post not found or already removed.'});}await client.query(`INSERT INTO community_post_moderation(post_id,school_id,moderator_id,action,reason) VALUES($1,$2,$3,'remove',$4)`,[q.rows[0].id,req.user.schoolId,req.user.id,reason]);await client.query('COMMIT');res.json({removed:true,id:q.rows[0].id});}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
});
app.get("/api/community/groups/:id/messages",async(req,res)=>{
 const member=await pool.query(`SELECT 1 FROM school_groups g JOIN group_members gm ON gm.group_id=g.id WHERE g.id=$1 AND g.school_id=$2 AND gm.user_id=$3`,[req.params.id,req.user.schoolId,req.user.id]);
 if(!member.rowCount)return res.status(403).json({error:"Join this study group to view its conversation."});
 const q=await pool.query(`SELECT m.id,m.body,m.message_type,m.resource_title,m.resource_url,m.created_at,m.author_id,u.name AS author_name
 FROM study_group_messages m JOIN users u ON u.id=m.author_id WHERE m.group_id=$1 ORDER BY m.created_at ASC LIMIT 300`,[req.params.id]);res.json(q.rows);
});
app.post("/api/community/groups/:id/messages",async(req,res)=>{
 const member=await pool.query(`SELECT g.id,g.name FROM school_groups g JOIN group_members gm ON gm.group_id=g.id WHERE g.id=$1 AND g.school_id=$2 AND gm.user_id=$3`,[req.params.id,req.user.schoolId,req.user.id]);
 if(!member.rowCount)return res.status(403).json({error:"Join this study group before posting."});
 const body=String(req.body?.body||"").trim(),type=String(req.body?.messageType||"discussion"),resourceTitle=String(req.body?.resourceTitle||"").trim().slice(0,160),resourceUrl=String(req.body?.resourceUrl||"").trim().slice(0,1000);
 if(!body||body.length>8000||!['discussion','note','question'].includes(type))return res.status(400).json({error:"Write a message or study note of up to 8,000 characters."});
 if(resourceUrl){try{const u=new URL(resourceUrl);if(!['http:','https:'].includes(u.protocol))throw Error();}catch{return res.status(400).json({error:"Add a valid http or https resource link."});}}
 const q=await pool.query(`INSERT INTO study_group_messages(group_id,author_id,body,message_type,resource_title,resource_url) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,body,message_type,resource_title,resource_url,created_at,author_id`,[req.params.id,req.user.id,body,type,resourceTitle,resourceUrl]);
 await pool.query(`INSERT INTO user_notifications(school_id,user_id,title,body,category,link) SELECT $1,gm.user_id,$2,$3,'group_message','/groups' FROM group_members gm WHERE gm.group_id=$4 AND gm.user_id<>$5`,[req.user.schoolId,`New message in ${member.rows[0].name||'your study group'}`,`${req.user.name} shared a ${type==='note'?'study note':type==='question'?'question':'message'} in your group.`,req.params.id,req.user.id]).catch(()=>{});
 res.status(201).json({...q.rows[0],author_name:req.user.name,avatar_url:req.user.avatar_url||null});
});
// Acedia Live: every meeting is created and joined through the signed-in school account.
app.get("/api/meetings",async(req,res)=>{
 const q=await pool.query(`SELECT m.id,m.group_id,m.class_id,m.subject,m.title,m.description,m.meeting_type,m.scheduled_at,m.status,m.created_at,m.created_by,
 u.name AS host_name,g.name AS group_name,c.name AS class_name,
 EXISTS(SELECT 1 FROM group_members gm WHERE gm.group_id=m.group_id AND gm.user_id=$2) AS is_member
 FROM live_meetings m JOIN users u ON u.id=m.created_by LEFT JOIN school_groups g ON g.id=m.group_id AND g.school_id=m.school_id LEFT JOIN classes c ON c.id=m.class_id AND c.school_id=m.school_id
 WHERE m.school_id=$1 AND m.status='scheduled'
 AND (m.group_id IS NULL OR EXISTS(SELECT 1 FROM group_members gm WHERE gm.group_id=m.group_id AND gm.user_id=$2) OR $3 IN ('admin','teacher'))
 AND (m.class_id IS NULL OR $3='admin'
   OR ($3='teacher' AND (EXISTS(SELECT 1 FROM timetable_entries te WHERE te.school_id=$1 AND te.teacher_id=$2 AND te.class_id=m.class_id) OR EXISTS(SELECT 1 FROM assignments a WHERE a.school_id=$1 AND a.teacher_id=$2 AND a.class_id=m.class_id)))
   OR ($3='student' AND EXISTS(SELECT 1 FROM users su WHERE su.id=$2 AND su.class_id=m.class_id))
   OR ($3='parent' AND EXISTS(SELECT 1 FROM guardian_links gl JOIN users child ON child.id=gl.student_id AND child.school_id=gl.school_id AND child.role='student' WHERE gl.school_id=$1 AND gl.parent_id=$2 AND gl.verified=TRUE AND child.class_id=m.class_id)))
 ORDER BY m.scheduled_at ASC LIMIT 100`,[req.user.schoolId,req.user.id,req.user.role]);
 res.json(q.rows);
});
app.post("/api/meetings",async(req,res)=>{
 const title=String(req.body?.title||"").trim(),description=String(req.body?.description||"").trim().slice(0,1200),groupId=req.body?.groupId?Number(req.body.groupId):null;
 const classId=req.body?.classId?Number(req.body.classId):null,subject=String(req.body?.subject||"").trim().slice(0,120);
 const repeatWeeks=Math.min(8,Math.max(1,Number.parseInt(req.body?.repeatWeeks,10)||1));
 if(title.length<3||title.length>140)return res.status(400).json({error:"Give the meeting a title between 3 and 140 characters."});
 let scheduledAt=new Date();if(req.body?.scheduledAt){scheduledAt=new Date(req.body.scheduledAt);if(Number.isNaN(scheduledAt.getTime()))return res.status(400).json({error:"Choose a valid meeting date and time."});if(scheduledAt.getTime()<Date.now()-5*60*1000)return res.status(400).json({error:"Choose a time that is not in the past."});}
 if(!['admin','teacher'].includes(req.user.role)&&!groupId)return res.status(403).json({error:"Students can create meetings inside study groups."});
 if(groupId&&classId)return res.status(400).json({error:"Choose a study group or a class, not both."});
 let group=null;
 if(groupId){const g=await pool.query(`SELECT g.id,g.name,g.created_by FROM school_groups g JOIN group_members gm ON gm.group_id=g.id WHERE g.id=$1 AND g.school_id=$2 AND gm.user_id=$3`,[groupId,req.user.schoolId,req.user.id]);if(!g.rowCount)return res.status(403).json({error:"Join the study group before scheduling its meeting."});group=g.rows[0];}
 if(classId){const c=await pool.query("SELECT id,name FROM classes WHERE id=$1 AND school_id=$2",[classId,req.user.schoolId]);if(!c.rowCount)return res.status(404).json({error:"Choose a class in your school."});if(req.user.role==='teacher'&&!await staffClassAccess(req,classId))return res.status(403).json({error:"You can only schedule lessons for classes assigned to you."});}
 const meetingType=groupId?"study":(req.body?.meetingType==="consultation"?"consultation":"lesson");
 const client=await pool.connect();const created=[];
 try{await client.query("BEGIN");for(let i=0;i<repeatWeeks;i++){const at=new Date(scheduledAt.getTime()+i*7*24*60*60*1000);const roomName=`acedia-${crypto.randomUUID().replaceAll('-','')}`;const q=await client.query(`INSERT INTO live_meetings(school_id,group_id,class_id,subject,created_by,title,description,room_name,meeting_type,scheduled_at)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id,group_id,class_id,subject,title,description,meeting_type,scheduled_at,status,created_at,created_by`,[req.user.schoolId,groupId,classId,subject,req.user.id,title,description,roomName,meetingType,at]);created.push({...q.rows[0],room_name:roomName});}await client.query("COMMIT");}
 catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
 const scheduledText=created.length===1?scheduledAt.toLocaleString():`${created.length} weekly sessions starting ${scheduledAt.toLocaleString()}`;
 if(groupId){await notifySafely("group meeting",`INSERT INTO user_notifications(school_id,user_id,title,body,category,link) SELECT $1,gm.user_id,$2,$3,'live_session','Live Sessions' FROM group_members gm WHERE gm.group_id=$4 AND gm.user_id<>$5`,[req.user.schoolId,`New study group meeting: ${title}`,`A live study session has been scheduled: ${scheduledText}.`,groupId,req.user.id]);}
 else{await notifySafely("school meeting",`INSERT INTO user_notifications(school_id,user_id,title,body,category,link) SELECT $1,u.id,$2,$3,'live_session','Live Sessions' FROM users u WHERE u.school_id=$1 AND u.id<>$4 AND u.role IN ('admin','teacher','student','parent') AND ($5::int IS NULL OR u.role='admin' OR (u.role='student' AND u.class_id=$5) OR (u.role='teacher' AND (EXISTS(SELECT 1 FROM timetable_entries te WHERE te.school_id=$1 AND te.teacher_id=u.id AND te.class_id=$5) OR EXISTS(SELECT 1 FROM assignments a WHERE a.school_id=$1 AND a.teacher_id=u.id AND a.class_id=$5))) OR (u.role='parent' AND EXISTS(SELECT 1 FROM guardian_links gl JOIN users child ON child.id=gl.student_id AND child.school_id=gl.school_id AND child.role='student' WHERE gl.school_id=$1 AND gl.parent_id=u.id AND gl.verified=TRUE AND child.class_id=$5)))`,[req.user.schoolId,`New online learning session: ${title}`,`A session has been scheduled: ${scheduledText}.`,req.user.id,classId]);}
 res.status(201).json({...created[0],createdCount:created.length,host_name:req.user.name,group_name:group?.name||null});
});
app.post("/api/meetings/:id/join",async(req,res)=>{
 const q=await pool.query(`SELECT m.*,u.name AS host_name,u.email AS host_email,g.name AS group_name
 FROM live_meetings m JOIN users u ON u.id=m.created_by LEFT JOIN school_groups g ON g.id=m.group_id
 WHERE m.id=$1 AND m.school_id=$2 AND m.status='scheduled'`,[req.params.id,req.user.schoolId]);
 if(!q.rowCount)return res.status(404).json({error:"This meeting is unavailable or has been cancelled."});
 const meeting=q.rows[0];
 if(meeting.class_id){let allowed=req.user.role==='admin';if(req.user.role==='teacher')allowed=await staffClassAccess(req,meeting.class_id);else if(req.user.role==='student'){const a=await pool.query("SELECT 1 FROM users WHERE id=$1 AND school_id=$2 AND class_id=$3",[req.user.id,req.user.schoolId,meeting.class_id]);allowed=!!a.rowCount;}else if(req.user.role==='parent'){const a=await pool.query("SELECT 1 FROM guardian_links gl JOIN users child ON child.id=gl.student_id AND child.school_id=gl.school_id AND child.role='student' WHERE gl.school_id=$1 AND gl.parent_id=$2 AND gl.verified=TRUE AND child.class_id=$3 LIMIT 1",[req.user.schoolId,req.user.id,meeting.class_id]);allowed=!!a.rowCount;}if(!allowed)return res.status(403).json({error:"This online lesson is only available to the selected class and its authorised staff or guardians."});}
 if(meeting.group_id){const member=await pool.query("SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2",[meeting.group_id,req.user.id]);if(!member.rowCount&&!['admin','teacher'].includes(req.user.role))return res.status(403).json({error:"Only members of this study group and school staff can join this meeting."});}
 const domain=String(process.env.JITSI_DOMAIN||"meet.jit.si").replace(/^https?:\/\//i,"").replace(/\/$/,"");
 const appId=String(process.env.JITSI_APP_ID||"").trim(),secret=String(process.env.JITSI_APP_SECRET||"");
 let token=null,demoMode=!secret||!appId||!process.env.JITSI_DOMAIN||domain==="meet.jit.si";
 if(demoMode&&process.env.NODE_ENV==="production")return res.status(503).json({error:"Acedia Live is not activated for production yet. Configure a secured Jitsi server using JITSI_DOMAIN, JITSI_APP_ID and JITSI_APP_SECRET, then try again."});
 if(!demoMode){
  const now=Math.floor(Date.now()/1000),isModerator=Number(meeting.created_by)===Number(req.user.id)||req.user.role==='admin';
  const payload={iss:appId,aud:process.env.JITSI_APP_AUDIENCE||"jitsi",sub:domain,room:meeting.room_name,iat:now,nbf:now-5,exp:now+3*60*60,context:{user:{id:String(req.user.id),name:req.user.name,email:req.user.email,moderator:isModerator}}};
  token=jwt.sign(payload,secret,{algorithm:"HS256"});
 }
 res.json({meetingId:meeting.id,title:meeting.title,domain,roomName:meeting.room_name,jwt:token,demoMode,hostName:meeting.host_name,groupName:meeting.group_name,
 warning:demoMode?"Jitsi is in test mode. meet.jit.si is not intended for production applications; configure JITSI_DOMAIN, JITSI_APP_ID and JITSI_APP_SECRET for secured meetings.":"Meeting access token issued for this signed-in account."});
});
app.patch("/api/meetings/:id/cancel",async(req,res)=>{
 const q=await pool.query("SELECT id,created_by FROM live_meetings WHERE id=$1 AND school_id=$2 AND status='scheduled'",[req.params.id,req.user.schoolId]);
 if(!q.rowCount)return res.status(404).json({error:"Meeting not found or already cancelled."});
 if(Number(q.rows[0].created_by)!==Number(req.user.id)&&req.user.role!=='admin'&&req.user.role!=='teacher')return res.status(403).json({error:"Only the meeting host or school staff can cancel this meeting."});
 await pool.query("UPDATE live_meetings SET status='cancelled' WHERE id=$1",[req.params.id]);res.json({cancelled:true});
});

app.get("/api/community/events",async(req,res)=>{
 const q=await pool.query("SELECT e.id,e.title,e.description,e.location,e.starts_at,e.created_at,u.name AS organiser FROM school_events e JOIN users u ON u.id=e.created_by WHERE e.school_id=$1 ORDER BY e.starts_at ASC LIMIT 100",[req.user.schoolId]);res.json(q.rows);
});
app.post("/api/community/events",allow("admin","teacher"),async(req,res)=>{
 const {title,description,location,startsAt}=req.body||{};const date=new Date(startsAt);
 if(!String(title||'').trim()||String(title).length>160||!startsAt||Number.isNaN(date.getTime()))return res.status(400).json({error:"Enter an event title and a valid date and time."});
 const q=await pool.query("INSERT INTO school_events(school_id,title,description,location,starts_at,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",[req.user.schoolId,String(title).trim(),String(description||'').slice(0,2000),String(location||'').slice(0,200),date,req.user.id]);res.status(201).json(q.rows[0]);
});
app.get("/api/community/contacts",async(req,res)=>{
 let roles=['admin','teacher','parent','student'];
 if(req.user.role==='student')roles=['admin','teacher'];
 else if(req.user.role==='parent')roles=['admin','teacher'];
 else if(req.user.role==='teacher')roles=['admin','teacher','parent'];
 const q=await pool.query("SELECT id,name,role,avatar_file FROM users WHERE school_id=$1 AND id<>$2 AND role=ANY($3::text[]) ORDER BY name",[req.user.schoolId,req.user.id,roles]);res.json(q.rows.map(c=>({...c,avatar_url:c.avatar_file?avatarMediaUrl(c.avatar_file,req.user.schoolId):'',avatar_file:undefined})));
});
app.get("/api/community/messages/:userId",async(req,res)=>{
 const other=Number(req.params.userId);if(!Number.isInteger(other)||other===req.user.id)return res.status(400).json({error:"Choose a valid school contact."});
 const target=await pool.query("SELECT id,role FROM users WHERE id=$1 AND school_id=$2",[other,req.user.schoolId]);if(!target.rowCount)return res.status(404).json({error:"Contact not found in this school."});
 if(!canMessage(req.user.role,target.rows[0].role))return res.status(403).json({error:"This conversation is not permitted by school messaging rules."});
 await pool.query("UPDATE direct_messages SET read_at=NOW() WHERE school_id=$1 AND sender_id=$2 AND recipient_id=$3 AND read_at IS NULL",[req.user.schoolId,other,req.user.id]);
 const q=await pool.query(`SELECT m.id,m.sender_id,m.recipient_id,m.body,m.created_at,m.read_at,u.name AS sender_name FROM direct_messages m JOIN users u ON u.id=m.sender_id WHERE m.school_id=$1 AND ((m.sender_id=$2 AND m.recipient_id=$3) OR (m.sender_id=$3 AND m.recipient_id=$2)) ORDER BY m.created_at ASC LIMIT 200`,[req.user.schoolId,req.user.id,other]);res.json(q.rows);
});
app.post("/api/community/messages/:userId",async(req,res)=>{
 const other=Number(req.params.userId),body=String(req.body?.body||'').trim();if(!Number.isInteger(other)||other===req.user.id||!body||body.length>4000)return res.status(400).json({error:"Choose a contact and enter a message of up to 4,000 characters."});
 const target=await pool.query("SELECT id,role FROM users WHERE id=$1 AND school_id=$2",[other,req.user.schoolId]);if(!target.rowCount)return res.status(404).json({error:"Contact not found in this school."});
 if(!canMessage(req.user.role,target.rows[0].role))return res.status(403).json({error:"This conversation is not permitted by school messaging rules."});
 const q=await pool.query("INSERT INTO direct_messages(school_id,sender_id,recipient_id,body) VALUES($1,$2,$3,$4) RETURNING id,sender_id,recipient_id,body,created_at",[req.user.schoolId,req.user.id,other,body]);await pool.query("INSERT INTO user_notifications(school_id,user_id,title,body,category,link) VALUES($1,$2,$3,$4,'direct_message','/messages')",[req.user.schoolId,other,`New message from ${req.user.name}`,body.slice(0,180)]).catch(()=>{});res.status(201).json(q.rows[0]);
});
// Academic and student administration: every query is constrained to the signed-in school.
app.get("/api/academic/admissions",allow("admin"),async(req,res)=>{
 const q=await pool.query(`SELECT a.*,u.name AS student_name,u.email,u.class_id,c.name AS class_name FROM student_admissions a JOIN users u ON u.id=a.student_id AND u.school_id=a.school_id AND u.role='student' LEFT JOIN classes c ON c.id=u.class_id AND c.school_id=u.school_id WHERE a.school_id=$1 ORDER BY a.admission_date DESC,a.id DESC`,[req.user.schoolId]);res.json(q.rows);
});
app.post("/api/academic/admissions",allow("admin"),async(req,res)=>{
 const {name,email,password,classId,admissionNumber,admissionDate,previousSchool}=req.body||{};
 const studentName=typeof name==="string"?name.trim():"",studentEmail=typeof email==="string"?email.trim().toLowerCase():"",admissionCode=typeof admissionNumber==="string"?admissionNumber.trim():"";
 const classKey=classId===undefined||classId===null||classId===""?null:Number(classId);
 if(!studentName||studentName.length>160||!/^\S+@\S+\.\S+$/.test(studentEmail)||studentEmail.length>254||typeof password!=="string"||password.length<8||password.length>200||Buffer.byteLength(password,"utf8")>72||!admissionCode||admissionCode.length>80)return res.status(400).json({error:"Provide a student name (up to 160 characters), valid email, temporary password (8–200 characters) and admission number (up to 80 characters)."});
 if(classKey!==null&&!Number.isSafeInteger(classKey))return res.status(400).json({error:"Choose a valid class."});
 if(admissionDate!==undefined&&admissionDate!==null&&admissionDate!==""&&!isValidDate(admissionDate))return res.status(400).json({error:"Enter a valid admission date in YYYY-MM-DD format."});
 if(previousSchool!==undefined&&previousSchool!==null&&typeof previousSchool!=="string")return res.status(400).json({error:"Previous school must be text."});
 if(classKey!==null){const c=await pool.query("SELECT id FROM classes WHERE id=$1 AND school_id=$2",[classKey,req.user.schoolId]);if(!c.rowCount)return res.status(400).json({error:"Class does not belong to this school."});}
 const client=await pool.connect();try{await client.query("BEGIN");const hash=await bcrypt.hash(password,12);const u=await client.query("INSERT INTO users(school_id,name,email,password_hash,role,class_id) VALUES($1,$2,$3,$4,'student',$5) RETURNING id,name,email,class_id",[req.user.schoolId,studentName,studentEmail,hash,classKey]);const a=await client.query("INSERT INTO student_admissions(school_id,student_id,admission_number,admission_date,previous_school,created_by) VALUES($1,$2,$3,COALESCE($4::date,CURRENT_DATE),$5,$6) RETURNING *",[req.user.schoolId,u.rows[0].id,admissionCode,admissionDate||null,typeof previousSchool==="string"?previousSchool.trim().slice(0,200):"",req.user.id]);await client.query("COMMIT");res.status(201).json({...a.rows[0],student_name:u.rows[0].name,email:u.rows[0].email});}catch(e){await client.query("ROLLBACK");res.status(400).json({error:e.code==='23505'?'Email or admission number is already in use.':'Could not register student.'});}finally{client.release();}
});
app.patch("/api/academic/admissions/:id",allow("admin"),async(req,res)=>{const admissionId=Number(req.params.id),status=req.body?.status;if(!Number.isSafeInteger(admissionId)||admissionId<=0)return res.status(400).json({error:'Choose a valid admission record.'});if(!['enrolled','withdrawn','transferred'].includes(status))return res.status(400).json({error:'Choose a valid student status.'});const q=await pool.query("UPDATE student_admissions SET status=$1 WHERE id=$2 AND school_id=$3 RETURNING *",[status,admissionId,req.user.schoolId]);if(!q.rowCount)return res.status(404).json({error:'Admission record not found.'});res.json(q.rows[0]);});
app.get("/api/academic/teachers",allow("admin","teacher"),async(req,res)=>{const q=await pool.query(`SELECT u.id,u.name,u.email,p.qualification,p.specialization,p.phone,p.employment_date,p.staff_number FROM users u LEFT JOIN teacher_profiles p ON p.teacher_id=u.id AND p.school_id=u.school_id WHERE u.school_id=$1 AND u.role IN ('teacher','admin') ORDER BY u.name`,[req.user.schoolId]);res.json(q.rows);});
app.put("/api/academic/teachers/:id",allow("admin"),async(req,res)=>{
 const teacherId=Number(req.params.id),b=req.body||{};
 if(!Number.isSafeInteger(teacherId)||teacherId<=0)return res.status(400).json({error:'Choose a valid teacher account.'});
 const fields=[['qualification',200],['specialization',200],['phone',50],['staffNumber',50]];
 for(const [key,max] of fields){if(b[key]!==undefined&&b[key]!==null&&typeof b[key]!=="string")return res.status(400).json({error:`${key} must be text.`});if(typeof b[key]==="string"&&b[key].trim().length>max)return res.status(400).json({error:`${key} must be ${max} characters or fewer.`});}
 if(b.employmentDate!==undefined&&b.employmentDate!==null&&b.employmentDate!==""&&!isValidDate(b.employmentDate))return res.status(400).json({error:'Enter a valid employment date in YYYY-MM-DD format.'});
 const t=await pool.query("SELECT id FROM users WHERE id=$1 AND school_id=$2 AND role='teacher'",[teacherId,req.user.schoolId]);
 if(!t.rowCount)return res.status(404).json({error:'Teacher not found in this school.'});
 try{
  const q=await pool.query(`INSERT INTO teacher_profiles(school_id,teacher_id,qualification,specialization,phone,employment_date,staff_number) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(school_id,teacher_id) DO UPDATE SET qualification=EXCLUDED.qualification,specialization=EXCLUDED.specialization,phone=EXCLUDED.phone,employment_date=EXCLUDED.employment_date,staff_number=EXCLUDED.staff_number RETURNING *`,[req.user.schoolId,teacherId,(b.qualification||'').trim(),(b.specialization||'').trim(),(b.phone||'').trim(),b.employmentDate||null,(b.staffNumber||'').trim()]);
  res.json(q.rows[0]);
 }catch(e){if(e.code==='23505')return res.status(409).json({error:'That staff number is already used by another staff member in this school.'});throw e;}
});
app.post("/api/academic/transfers",allow("admin"),async(req,res)=>{const {studentId,toClassId,reason}=req.body||{};const client=await pool.connect();try{await client.query('BEGIN');const s=await client.query("SELECT id,class_id FROM users WHERE id=$1 AND school_id=$2 AND role='student' FOR UPDATE",[studentId,req.user.schoolId]);const c=await client.query("SELECT id FROM classes WHERE id=$1 AND school_id=$2",[toClassId,req.user.schoolId]);if(!s.rowCount||!c.rowCount){await client.query('ROLLBACK');return res.status(404).json({error:'Student or destination class not found in this school.'});}if(String(s.rows[0].class_id||'')===String(toClassId)){await client.query('ROLLBACK');return res.status(400).json({error:'Student is already enrolled in that class.'});}const t=await client.query("INSERT INTO student_transfers(school_id,student_id,from_class_id,to_class_id,reason,transferred_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",[req.user.schoolId,studentId,s.rows[0].class_id,toClassId,String(reason||'').slice(0,500),req.user.id]);await client.query("UPDATE users SET class_id=$1 WHERE id=$2 AND school_id=$3",[toClassId,studentId,req.user.schoolId]);await client.query('COMMIT');res.status(201).json(t.rows[0]);}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}});
app.get("/api/academic/transfers",allow("admin","teacher"),async(req,res)=>{const q=await pool.query(`SELECT t.*,u.name AS student_name,fc.name AS from_class,tc.name AS to_class FROM student_transfers t JOIN users u ON u.id=t.student_id LEFT JOIN classes fc ON fc.id=t.from_class_id JOIN classes tc ON tc.id=t.to_class_id WHERE t.school_id=$1 AND ($2::text<>'teacher' OR u.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$3 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$3)) ORDER BY t.transferred_at DESC LIMIT 200`,[req.user.schoolId,req.user.role,req.user.id]);res.json(q.rows);});
const staffClassAccess = async (req,classId) => {
 if(req.user.role==='admin') return true;
 const q=await pool.query(`SELECT 1 FROM classes c WHERE c.id=$1 AND c.school_id=$2 AND (EXISTS(SELECT 1 FROM timetable_entries t WHERE t.school_id=$2 AND t.class_id=c.id AND t.teacher_id=$3) OR EXISTS(SELECT 1 FROM assignments a WHERE a.school_id=$2 AND a.class_id=c.id AND a.teacher_id=$3))`,[classId,req.user.schoolId,req.user.id]);
 return !!q.rowCount;
};
app.get("/api/teacher-tools/lesson-plans",allow("admin","teacher"),async(req,res)=>{
 const q=await pool.query(`SELECT p.*,c.name class_name,u.name teacher_name FROM teacher_lesson_plans p JOIN classes c ON c.id=p.class_id AND c.school_id=p.school_id JOIN users u ON u.id=p.teacher_id AND u.school_id=p.school_id WHERE p.school_id=$1 AND ($2='admin' OR p.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$3 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$3)) ORDER BY p.lesson_date DESC NULLS LAST,p.updated_at DESC LIMIT 500`,[req.user.schoolId,req.user.role,req.user.id]);res.json(q.rows);
});
app.post("/api/teacher-tools/lesson-plans",allow("admin","teacher"),async(req,res)=>{
 const b=req.body||{},classId=Number(b.classId),duration=Number(b.durationMinutes||40);
 if(!classId||!String(b.subject||'').trim()||!String(b.topic||'').trim()||!Number.isInteger(duration)||duration<5||duration>300)return res.status(400).json({error:'Choose a class and enter a subject, topic and valid lesson duration.'});
 if(!await staffClassAccess(req,classId))return res.status(403).json({error:'You can only plan lessons for classes assigned to you.'});
 const q=await pool.query(`INSERT INTO teacher_lesson_plans(school_id,teacher_id,class_id,subject,topic,learning_objectives,activities,resources,assessment,lesson_date,duration_minutes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,[req.user.schoolId,req.user.id,classId,String(b.subject).trim().slice(0,100),String(b.topic).trim().slice(0,180),String(b.learningObjectives||'').slice(0,3000),String(b.activities||'').slice(0,4000),String(b.resources||'').slice(0,2000),String(b.assessment||'').slice(0,2000),b.lessonDate||null,duration]);res.status(201).json(q.rows[0]);
});
app.patch("/api/teacher-tools/lesson-plans/:id",allow("admin","teacher"),async(req,res)=>{
 const status=req.body?.status;if(!['planned','taught','deferred'].includes(status))return res.status(400).json({error:'Choose a valid lesson status.'});
 const q=await pool.query(`UPDATE teacher_lesson_plans SET status=$1,updated_at=NOW() WHERE id=$2 AND school_id=$3 AND ($4='admin' OR teacher_id=$5) RETURNING *`,[status,req.params.id,req.user.schoolId,req.user.role,req.user.id]);if(!q.rowCount)return res.status(404).json({error:'Lesson plan not found or access denied.'});res.json(q.rows[0]);
});
app.get("/api/teacher-tools/questions",allow("admin","teacher"),async(req,res)=>{const q=await pool.query(`SELECT q.*,c.name class_name,u.name creator_name FROM teacher_question_bank q LEFT JOIN classes c ON c.id=q.class_id AND c.school_id=q.school_id JOIN users u ON u.id=q.created_by AND u.school_id=q.school_id WHERE q.school_id=$1 ORDER BY q.created_at DESC LIMIT 500`,[req.user.schoolId]);res.json(q.rows)});
app.post("/api/teacher-tools/questions",allow("admin","teacher"),async(req,res)=>{const b=req.body||{},type=String(b.questionType||'short_answer'),options=Array.isArray(b.options)?b.options.map(x=>String(x).slice(0,500)).slice(0,6):[],marks=Number(b.marks||1),classId=b.classId?Number(b.classId):null;if(!String(b.subject||'').trim()||!String(b.question||'').trim()||!['multiple_choice','short_answer','true_false','essay'].includes(type)||!Number.isFinite(marks)||marks<=0||marks>1000)return res.status(400).json({error:'Enter a subject, question and valid question settings.'});if(classId&&!await staffClassAccess(req,classId))return res.status(403).json({error:'You can only assign questions to classes assigned to you.'});if(type==='multiple_choice'&&options.filter(Boolean).length<2)return res.status(400).json({error:'Multiple-choice questions need at least two options.'});const q=await pool.query(`INSERT INTO teacher_question_bank(school_id,created_by,subject,topic,question,question_type,options,answer,marks,class_id) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10) RETURNING *`,[req.user.schoolId,req.user.id,String(b.subject).trim().slice(0,100),String(b.topic||'').slice(0,180),String(b.question).trim().slice(0,4000),type,JSON.stringify(options),String(b.answer||'').slice(0,2000),marks,classId]);res.status(201).json(q.rows[0])});
app.get("/api/teacher-tools/interventions",allow("admin","teacher"),async(req,res)=>{const q=await pool.query(`SELECT i.*,s.name student_name,s.class_id,c.name class_name,t.name teacher_name FROM student_intervention_cases i JOIN users s ON s.id=i.student_id AND s.school_id=i.school_id AND s.role='student' LEFT JOIN classes c ON c.id=s.class_id AND c.school_id=s.school_id JOIN users t ON t.id=i.teacher_id AND t.school_id=i.school_id WHERE i.school_id=$1 AND ($2='admin' OR (i.teacher_id=$3 AND s.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$3 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$3))) ORDER BY i.updated_at DESC LIMIT 500`,[req.user.schoolId,req.user.role,req.user.id]);res.json(q.rows)});
app.post("/api/teacher-tools/interventions",allow("admin","teacher"),async(req,res)=>{const b=req.body||{},studentId=Number(b.studentId),s=await pool.query("SELECT id,class_id FROM users WHERE id=$1 AND school_id=$2 AND role='student'",[studentId,req.user.schoolId]);if(!s.rowCount)return res.status(404).json({error:'Student not found in this school.'});if(req.user.role==='teacher'&&(!s.rows[0].class_id||!await staffClassAccess(req,s.rows[0].class_id)))return res.status(403).json({error:'You can only create intervention plans for students in your assigned classes.'});if(!String(b.concern||'').trim()||!String(b.actionPlan||'').trim())return res.status(400).json({error:'Describe the concern and the support action plan.'});const q=await pool.query(`INSERT INTO student_intervention_cases(school_id,student_id,teacher_id,subject,concern,action_plan,review_date) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,[req.user.schoolId,studentId,req.user.id,String(b.subject||'').slice(0,100),String(b.concern).trim().slice(0,2000),String(b.actionPlan).trim().slice(0,3000),b.reviewDate||null]);res.status(201).json(q.rows[0])});
app.patch("/api/teacher-tools/interventions/:id",allow("admin","teacher"),async(req,res)=>{const status=req.body?.status,notes=String(req.body?.outcomeNotes||'').slice(0,3000);if(!['open','in_progress','resolved','closed'].includes(status))return res.status(400).json({error:'Choose a valid case status.'});const q=await pool.query(`UPDATE student_intervention_cases SET status=$1,outcome_notes=$2,updated_at=NOW() WHERE id=$3 AND school_id=$4 AND ($5='admin' OR teacher_id=$6) RETURNING *`,[status,notes,req.params.id,req.user.schoolId,req.user.role,req.user.id]);if(!q.rowCount)return res.status(404).json({error:'Intervention case not found or access denied.'});res.json(q.rows[0])});
// Published document-led courses are stored independently from lesson-plan records.
app.get("/api/courses",allow("admin","teacher","student","parent"),async(req,res)=>{
 const q=await pool.query(`SELECT c.*,u.name teacher_name,cl.name class_name,m.title source_title,
  COALESCE(json_agg(json_build_object('id',l.id,'position',l.position,'title',l.title,'source_content',l.source_content,'learning_objectives',l.learning_objectives,'lesson_type',l.lesson_type) ORDER BY l.position) FILTER(WHERE l.id IS NOT NULL),'[]'::json) lessons,
  (SELECT COUNT(*)::int FROM learning_course_versions v WHERE v.course_id=c.id) version_count,
  (SELECT snapshot FROM learning_course_versions v WHERE v.course_id=c.id ORDER BY version_number DESC LIMIT 1) latest_version_snapshot
  FROM learning_courses c JOIN users u ON u.id=c.teacher_id AND u.school_id=c.school_id JOIN classes cl ON cl.id=c.class_id AND cl.school_id=c.school_id
  LEFT JOIN materials m ON m.id=c.source_material_id AND m.school_id=c.school_id LEFT JOIN learning_course_lessons l ON l.course_id=c.id
  WHERE c.school_id=$1 AND (($2 IN ('admin','teacher') AND ($2='admin' OR c.teacher_id=$3 OR c.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$1 AND teacher_id=$3 UNION SELECT class_id FROM assignments WHERE school_id=$1 AND teacher_id=$3))) OR ($2 IN ('student','parent') AND c.status='published' AND ($2='parent' OR cl.id=(SELECT class_id FROM users WHERE id=$3 AND school_id=$1))))
  GROUP BY c.id,u.name,cl.name,m.title ORDER BY c.created_at DESC`,[req.user.schoolId,req.user.role,req.user.id]);
 res.json(q.rows.map(row=>{const snapshot=row.latest_version_snapshot;if(snapshot&&typeof snapshot==='object')return {...row,...snapshot,course_topic:snapshot.courseTopic||row.course_topic,lessons:snapshot.lessons||row.lessons,version_count:row.version_count,latest_version_snapshot:undefined};return row;}));
});
const courseLessonTypes=new Set(['reading','worked_example','activity','discussion','assessment']);
function cleanCourseSnapshot(b){return {title:String(b.title||'').trim().slice(0,180),subject:String(b.subject||'').trim().slice(0,100),courseTopic:String(b.courseTopic||'').slice(0,180),learning_outcome:String(b.learningOutcome||'').slice(0,3000),assessment_approach:String(b.assessmentApproach||'').slice(0,2000),template:String(b.template||'custom').slice(0,60),lessons:(Array.isArray(b.lessons)?b.lessons:[]).map((l,i)=>({id:i+1,position:i+1,title:String(l.title||'').trim().slice(0,180),source_content:String(l.sourceContent||'').slice(0,12000),learning_objectives:String(l.learningObjectives||b.learningOutcome||'').slice(0,3000),lesson_type:courseLessonTypes.has(l.lessonType)?l.lessonType:'reading'}))};}
app.post("/api/courses",allow("admin","teacher"),async(req,res)=>{
 const b=req.body||{},classId=Number(b.classId),snapshot=cleanCourseSnapshot(b),lessons=snapshot.lessons;
 if(!snapshot.title||!snapshot.subject||!classId||!lessons.length||lessons.length>40||lessons.some(x=>!x.title||!x.source_content))return res.status(400).json({error:'A course needs a title, subject, class and 1–40 lessons with source content.'});
 if(!await staffClassAccess(req,classId))return res.status(403).json({error:'You can only publish courses for classes assigned to you.'});
 const sourceIds=[...new Set((Array.isArray(b.sourceMaterialIds)?b.sourceMaterialIds:b.sourceMaterialId?[b.sourceMaterialId]:[]).map(Number).filter(Number.isSafeInteger))];if(sourceIds.length>5)return res.status(400).json({error:'A course can combine up to five source documents.'});if(sourceIds.length){const m=await pool.query('SELECT id FROM materials WHERE id=ANY($1::bigint[]) AND school_id=$2 AND moderation_status=\'approved\'', [sourceIds,req.user.schoolId]);if(m.rowCount!==sourceIds.length)return res.status(404).json({error:'One or more selected source documents are unavailable or not approved.'});}
 const client=await pool.connect();try{await client.query('BEGIN');const c=await client.query(`INSERT INTO learning_courses(school_id,teacher_id,class_id,source_material_id,source_material_ids,course_topic,title,subject,learning_outcome,assessment_approach,status) VALUES($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11) RETURNING id`,[req.user.schoolId,req.user.id,classId,sourceIds[0]||null,JSON.stringify(sourceIds),snapshot.courseTopic,snapshot.title,snapshot.subject,snapshot.learning_outcome,snapshot.assessment_approach,b.status==='draft'?'draft':'published']);for(let i=0;i<lessons.length;i++){const l=lessons[i];await client.query(`INSERT INTO learning_course_lessons(course_id,position,title,source_content,learning_objectives,lesson_type) VALUES($1,$2,$3,$4,$5,$6)`,[c.rows[0].id,i+1,l.title,l.source_content,l.learning_objectives,l.lesson_type]);}snapshot.template=String(b.template||'custom').slice(0,60);await client.query(`INSERT INTO learning_course_versions(course_id,version_number,snapshot,change_note,created_by) VALUES($1,1,$2::jsonb,'Initial course version',$3)`,[c.rows[0].id,JSON.stringify(snapshot),req.user.id]);await client.query('COMMIT');res.status(201).json({id:c.rows[0].id,version:1,message:'Course created with version history and ordered lessons.'});}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
});
app.get("/api/courses/:id/versions",allow("admin","teacher"),async(req,res)=>{
 const id=Number(req.params.id);if(!Number.isSafeInteger(id)||id<=0)return res.status(400).json({error:'Choose a valid course.'});
 const access=await pool.query(`SELECT id FROM learning_courses WHERE id=$1 AND school_id=$2 AND ($3='admin' OR teacher_id=$4 OR class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$2 AND teacher_id=$4 UNION SELECT class_id FROM assignments WHERE school_id=$2 AND teacher_id=$4))`,[id,req.user.schoolId,req.user.role,req.user.id]);if(!access.rowCount)return res.status(404).json({error:'Course not found or access denied.'});
 const q=await pool.query('SELECT id,version_number,change_note,created_at,created_by FROM learning_course_versions WHERE course_id=$1 ORDER BY version_number DESC',[id]);res.json(q.rows);
});
app.post("/api/courses/:id/versions",allow("admin","teacher"),async(req,res)=>{
 const id=Number(req.params.id),b=req.body||{},snapshot=cleanCourseSnapshot(b),classId=Number(b.classId);
 if(!Number.isSafeInteger(id)||id<=0||!snapshot.title||!snapshot.subject||!classId||!snapshot.lessons.length||snapshot.lessons.length>40||snapshot.lessons.some(x=>!x.title||!x.source_content))return res.status(400).json({error:'A revision needs a title, subject, class and 1–40 complete lessons.'});
 const client=await pool.connect();try{await client.query('BEGIN');const current=await client.query('SELECT * FROM learning_courses WHERE id=$1 AND school_id=$2 FOR UPDATE',[id,req.user.schoolId]);if(!current.rowCount){await client.query('ROLLBACK');return res.status(404).json({error:'Course not found.'});}if(req.user.role!=='admin'&&Number(current.rows[0].teacher_id)!==Number(req.user.id)){await client.query('ROLLBACK');return res.status(403).json({error:'Only the course author or a school administrator can create a revision.'});}if(!await staffClassAccess(req,classId)){await client.query('ROLLBACK');return res.status(403).json({error:'You can only assign revisions to classes you are authorised to teach.'});}
 const sourceIds=[...new Set((Array.isArray(b.sourceMaterialIds)?b.sourceMaterialIds:[]).map(Number).filter(Number.isSafeInteger))];if(sourceIds.length>5){await client.query('ROLLBACK');return res.status(400).json({error:'A course can combine up to five source documents.'});}if(sourceIds.length){const m=await client.query('SELECT id FROM materials WHERE id=ANY($1::bigint[]) AND school_id=$2 AND moderation_status=\'approved\'',[sourceIds,req.user.schoolId]);if(m.rowCount!==sourceIds.length){await client.query('ROLLBACK');return res.status(404).json({error:'One or more selected source documents are unavailable or not approved.'});}}
 const n=await client.query('SELECT COALESCE(MAX(version_number),0)+1 AS next FROM learning_course_versions WHERE course_id=$1',[id]);snapshot.template=String(b.template||'custom').slice(0,60);const note=String(b.changeNote||'Course content revised').slice(0,500);await client.query('UPDATE learning_courses SET class_id=$1,source_material_id=$2,source_material_ids=$3::jsonb,course_topic=$4,title=$5,subject=$6,learning_outcome=$7,assessment_approach=$8,updated_at=NOW() WHERE id=$9',[classId,sourceIds[0]||null,JSON.stringify(sourceIds),snapshot.courseTopic,snapshot.title,snapshot.subject,snapshot.learning_outcome,snapshot.assessment_approach,id]);await client.query('INSERT INTO learning_course_versions(course_id,version_number,snapshot,change_note,created_by) VALUES($1,$2,$3::jsonb,$4,$5)',[id,n.rows[0].next,JSON.stringify(snapshot),note,req.user.id]);await client.query('COMMIT');res.status(201).json({id,version:n.rows[0].next,message:'A new course revision was saved. Previous versions remain available in the history.'});
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
});
app.get("/api/academic/exams",allow("admin","teacher","student","parent"),async(req,res)=>{const q=await pool.query("SELECT * FROM examinations WHERE school_id=$1 AND ($2 IN ('admin','teacher') OR status='published') ORDER BY starts_on DESC NULLS LAST,id DESC",[req.user.schoolId,req.user.role]);res.json(q.rows);});
app.post("/api/academic/exams",allow("admin","teacher"),async(req,res)=>{const {title,term,academicYear,startsOn,endsOn}=req.body||{};if(typeof title!=="string"||!title.trim()||title.trim().length>180)return res.status(400).json({error:'Enter an examination title of 1–180 characters.'});if((startsOn&&!isValidDate(startsOn))||(endsOn&&!isValidDate(endsOn)))return res.status(400).json({error:'Enter valid examination dates in YYYY-MM-DD format.'});if(startsOn&&endsOn&&endsOn<startsOn)return res.status(400).json({error:'End date cannot be before start date.'});const q=await pool.query("INSERT INTO examinations(school_id,title,term,academic_year,starts_on,ends_on,created_by) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *",[req.user.schoolId,title.trim(),String(term||'').slice(0,80),String(academicYear||'').slice(0,20),startsOn||null,endsOn||null,req.user.id]);res.status(201).json(q.rows[0]);});
app.patch("/api/academic/exams/:id",allow("admin"),async(req,res)=>{const status=req.body?.status;if(!['draft','published','completed'].includes(status))return res.status(400).json({error:'Invalid exam status.'});const q=await pool.query("UPDATE examinations SET status=$1 WHERE id=$2 AND school_id=$3 RETURNING *",[status,req.params.id,req.user.schoolId]);if(!q.rowCount)return res.status(404).json({error:'Exam not found.'});res.json(q.rows[0]);});
app.get("/api/academic/exams/:id/results",allow("admin","teacher","student","parent"),async(req,res)=>{const examId=Number(req.params.id);if(!Number.isSafeInteger(examId)||examId<=0)return res.status(400).json({error:"Choose a valid examination."});const q=await pool.query(`SELECT r.*,u.name AS student_name,e.title AS exam_title FROM exam_results r JOIN examinations e ON e.id=r.exam_id JOIN users u ON u.id=r.student_id WHERE r.exam_id=$1 AND r.school_id=$2 AND ($3 IN ('admin','teacher') OR e.status='published') AND ($3 IN ('admin','teacher') OR r.student_id=$4 OR EXISTS(SELECT 1 FROM guardian_links g JOIN users child ON child.id=g.student_id AND child.school_id=g.school_id AND child.role='student' WHERE g.school_id=$2 AND g.parent_id=$4 AND g.student_id=r.student_id AND g.verified=TRUE)) AND ($3<>'teacher' OR u.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$2 AND teacher_id=$4 UNION SELECT class_id FROM assignments WHERE school_id=$2 AND teacher_id=$4)) ORDER BY u.name,r.subject`,[examId,req.user.schoolId,req.user.role,req.user.id]);res.json(q.rows);});
app.post("/api/academic/exams/:id/results",allow("admin","teacher"),async(req,res)=>{
 const {studentId,subject,score,maxScore,teacherComment}=req.body||{};
 const examId=Number(req.params.id),sid=Number(studentId);
 const hasNumericValue=v=>(typeof v==="number"&&Number.isFinite(v))||(typeof v==="string"&&v.trim()!==""&&Number.isFinite(Number(v)));
 const sc=hasNumericValue(score)?Number(score):NaN,mx=hasNumericValue(maxScore)?Number(maxScore):NaN;
 if(!Number.isSafeInteger(examId)||examId<=0||!Number.isSafeInteger(sid)||sid<=0||typeof subject!=="string"||!subject.trim()||subject.trim().length>100||!Number.isFinite(sc)||!Number.isFinite(mx)||mx<=0||sc<0||sc>mx||!Number.isFinite(sc/mx))return res.status(400).json({error:'Enter a subject and valid score not exceeding the maximum.'});
 const client=await pool.connect();
 try{
  await client.query("BEGIN");
  const e=await client.query("SELECT id,status FROM examinations WHERE id=$1 AND school_id=$2 FOR UPDATE",[examId,req.user.schoolId]);
  if(!e.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:'Exam not found in this school.'});}
  if(e.rows[0].status!=="draft"){await client.query("ROLLBACK");return res.status(409).json({error:'Results can only be entered or changed while the examination is in draft. Ask an administrator to return it to draft first.'});}
  const student=await client.query("SELECT id,class_id FROM users WHERE id=$1 AND school_id=$2 AND role='student'",[sid,req.user.schoolId]);
  if(!student.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:'Student not found in this school.'});}
  if(req.user.role==='teacher'){
   const permitted=await client.query("SELECT 1 FROM timetable_entries WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 UNION SELECT 1 FROM assignments WHERE school_id=$1 AND teacher_id=$2 AND class_id=$3 LIMIT 1",[req.user.schoolId,req.user.id,student.rows[0].class_id]);
   if(!permitted.rowCount){await client.query("ROLLBACK");return res.status(403).json({error:'You can only enter results for students in your assigned classes.'});}
  }
  const q=await client.query(`INSERT INTO exam_results(school_id,exam_id,student_id,subject,score,max_score,teacher_comment,entered_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(exam_id,student_id,subject) DO UPDATE SET score=EXCLUDED.score,max_score=EXCLUDED.max_score,teacher_comment=EXCLUDED.teacher_comment,entered_by=EXCLUDED.entered_by RETURNING *`,[req.user.schoolId,examId,sid,subject.trim(),sc,mx,String(teacherComment||'').slice(0,1000),req.user.id]);
  await client.query("COMMIT");res.status(201).json(q.rows[0]);
 }catch(error){await client.query("ROLLBACK").catch(()=>{});throw error;}finally{client.release();}
});
app.get("/api/academic/report-cards/:studentId",allow("admin","teacher","student","parent"),async(req,res)=>{const sid=Number(req.params.studentId);if(!Number.isSafeInteger(sid)||sid<=0)return res.status(400).json({error:'Choose a valid student account.'});if(req.user.role==='student'&&sid!==req.user.id)return res.status(403).json({error:'You can only view your own report card.'});if(req.user.role==='parent'){const g=await pool.query("SELECT g.id FROM guardian_links g JOIN users child ON child.id=g.student_id AND child.school_id=g.school_id AND child.role='student' WHERE g.school_id=$1 AND g.parent_id=$2 AND g.student_id=$3 AND g.verified=TRUE",[req.user.schoolId,req.user.id,sid]);if(!g.rowCount)return res.status(403).json({error:'This student is not linked to your verified parent account.'});}if(req.user.role==='teacher'){const permitted=await pool.query("SELECT 1 FROM users s WHERE s.id=$1 AND s.school_id=$2 AND s.role='student' AND s.class_id IN (SELECT class_id FROM timetable_entries WHERE school_id=$2 AND teacher_id=$3 UNION SELECT class_id FROM assignments WHERE school_id=$2 AND teacher_id=$3)",[sid,req.user.schoolId,req.user.id]);if(!permitted.rowCount)return res.status(403).json({error:'You can only view report cards for students in your assigned classes.'});}const q=await pool.query(`SELECT e.title,e.term,e.academic_year,e.starts_on,r.subject,r.score,r.max_score,r.teacher_comment,ROUND(r.score*100/NULLIF(r.max_score,0),1) AS percentage FROM exam_results r JOIN examinations e ON e.id=r.exam_id WHERE r.school_id=$1 AND r.student_id=$2 AND e.status='published' ORDER BY e.starts_on DESC NULLS LAST,e.title,r.subject`,[req.user.schoolId,sid]);res.json(q.rows);});
app.get("/api/academic/guardians",allow("admin"),async(req,res)=>{const q=await pool.query(`SELECT g.*,p.name AS parent_name,p.email AS parent_email,s.name AS student_name FROM guardian_links g JOIN users p ON p.id=g.parent_id AND p.school_id=g.school_id AND p.role='parent' JOIN users s ON s.id=g.student_id AND s.school_id=g.school_id AND s.role='student' WHERE g.school_id=$1 ORDER BY s.name,p.name`,[req.user.schoolId]);res.json(q.rows);});
app.post("/api/academic/guardians",allow("admin"),async(req,res)=>{const {parentId,studentId,relationship}=req.body||{};const q=await pool.query("SELECT id,role FROM users WHERE id=ANY($1::int[]) AND school_id=$2",[[Number(parentId),Number(studentId)],req.user.schoolId]);const parent=q.rows.find(x=>x.id===Number(parentId)&&x.role==='parent'),student=q.rows.find(x=>x.id===Number(studentId)&&x.role==='student');if(!parent||!student)return res.status(400).json({error:'Choose a parent account and a student from this school.'});try{const r=await pool.query("INSERT INTO guardian_links(school_id,parent_id,student_id,relationship,verified) VALUES($1,$2,$3,$4,TRUE) RETURNING *",[req.user.schoolId,parentId,studentId,String(relationship||'Parent').slice(0,80)]);res.status(201).json(r.rows[0]);}catch(e){res.status(400).json({error:'This guardian relationship already exists.'});}});
app.get("/api/academic/documents",allow("admin","teacher"),async(req,res)=>{const q=await pool.query("SELECT id,title,category,original_name,mime_type,created_at FROM school_documents WHERE school_id=$1 ORDER BY created_at DESC",[req.user.schoolId]);res.json(q.rows);});
app.post("/api/academic/documents",allow("admin","teacher"),upload.single('file'),async(req,res)=>{
 if(!req.file)return res.status(400).json({error:'Choose a document to upload.'});
 if(!await hasExpectedUploadSignature(req.file)){await fs.promises.unlink(req.file.path).catch(()=>{});return res.status(400).json({error:'The uploaded document content does not match its declared file type.'});}
 const title=String(req.body?.title||req.file.originalname).slice(0,180),category=String(req.body?.category||'General').slice(0,80);
 try {
  const q=await pool.query("INSERT INTO school_documents(school_id,title,category,original_name,stored_name,mime_type,uploaded_by) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,title,category,original_name,mime_type,created_at",[req.user.schoolId,title,category,req.file.originalname,req.file.filename,req.file.mimetype,req.user.id]);
  res.status(201).json(q.rows[0]);
 } catch(error) {
  await fs.promises.unlink(req.file.path).catch(()=>{});
  throw error;
 }
});
app.get("/api/academic/documents/:id/download",allow("admin","teacher"),async(req,res)=>{const q=await pool.query("SELECT * FROM school_documents WHERE id=$1 AND school_id=$2",[req.params.id,req.user.schoolId]);if(!q.rowCount)return res.status(404).json({error:'Document not found.'});const f=path.join(uploadDir,q.rows[0].stored_name);if(!fs.existsSync(f))return res.status(404).json({error:'Stored document is unavailable.'});res.download(f,q.rows[0].original_name);});

// Parent/student portal: only verified guardian relationships expose a child's records.
app.get("/api/portal/children",allow("parent"),async(req,res)=>{
 const q=await pool.query(`SELECT u.id,u.name,u.email,c.name AS class_name,g.relationship,
   (SELECT COUNT(*)::int FROM attendance_records a WHERE a.school_id=g.school_id AND a.student_id=u.id AND a.status='absent' AND a.attendance_date>=CURRENT_DATE-30) AS absences,
   (SELECT CASE WHEN COUNT(DISTINCT f.currency)<=1 THEN COALESCE(SUM(f.amount-f.amount_paid),0)::numeric(12,2) ELSE NULL END FROM fee_records f WHERE f.school_id=g.school_id AND f.student_id=u.id) AS fee_balance,
   (SELECT COALESCE(json_agg(json_build_object('currency',balances.currency,'balance',balances.balance) ORDER BY balances.currency),'[]'::json)
      FROM (SELECT f.currency,SUM(f.amount-f.amount_paid)::numeric(12,2) AS balance FROM fee_records f
            WHERE f.school_id=g.school_id AND f.student_id=u.id GROUP BY f.currency) balances) AS fee_balances
   FROM guardian_links g JOIN users u ON u.id=g.student_id AND u.school_id=g.school_id AND u.role='student' LEFT JOIN classes c ON c.id=u.class_id AND c.school_id=u.school_id
   WHERE g.school_id=$1 AND g.parent_id=$2 AND g.verified=TRUE ORDER BY u.name`,[req.user.schoolId,req.user.id]);res.json(q.rows);
});
app.get("/api/portal/children/:id/overview",allow("parent","student"),async(req,res)=>{
 const sid=Number(req.params.id);if(!Number.isSafeInteger(sid)||sid<=0)return res.status(400).json({error:"Choose a valid student account."});
 if(req.user.role==='student'&&sid!==req.user.id)return res.status(403).json({error:"You can only view your own records."});
 if(req.user.role==='parent'){const g=await pool.query("SELECT g.id FROM guardian_links g JOIN users child ON child.id=g.student_id AND child.school_id=g.school_id AND child.role='student' WHERE g.school_id=$1 AND g.parent_id=$2 AND g.student_id=$3 AND g.verified=TRUE",[req.user.schoolId,req.user.id,sid]);if(!g.rowCount)return res.status(403).json({error:"This student is not linked to your verified parent account."});}
 const [attendance,fees,assignments,results,study,dailyTasks,trackedStudy]=await Promise.all([
  pool.query("SELECT attendance_date,status,note FROM attendance_records WHERE school_id=$1 AND student_id=$2 ORDER BY attendance_date DESC LIMIT 60",[req.user.schoolId,sid]),
  pool.query(`SELECT f.description,f.amount,f.currency,f.amount_paid,f.due_date,f.status,COALESCE((SELECT json_agg(i ORDER BY i.installment_no) FROM fee_installments i WHERE i.fee_record_id=f.id),'[]'::json) installments FROM fee_records f WHERE f.school_id=$1 AND f.student_id=$2 ORDER BY f.due_date NULLS LAST,f.created_at DESC`,[req.user.schoolId,sid]),
  pool.query("SELECT a.id,a.title,a.subject,a.due_at,s.submitted_at,s.score FROM assignments a LEFT JOIN submissions s ON s.assignment_id=a.id AND s.student_id=$2 WHERE a.school_id=$1 AND (a.class_id IS NULL OR a.class_id=(SELECT class_id FROM users WHERE id=$2 AND school_id=$1)) AND (a.publish_at IS NULL OR a.publish_at<=NOW()) ORDER BY a.due_at NULLS LAST LIMIT 50",[req.user.schoolId,sid]),
  pool.query("SELECT e.title,e.term,e.academic_year,r.subject,r.score,r.max_score,r.teacher_comment,ROUND(r.score*100/NULLIF(r.max_score,0),1) percentage FROM exam_results r JOIN examinations e ON e.id=r.exam_id WHERE r.school_id=$1 AND r.student_id=$2 AND e.status='published' ORDER BY e.starts_on DESC NULLS LAST",[req.user.schoolId,sid]),
  pool.query("SELECT subject,topic,duration_minutes,effectiveness,studied_at FROM study_sessions WHERE school_id=$1 AND student_id=$2 ORDER BY studied_at DESC LIMIT 20",[req.user.schoolId,sid]),
  pool.query("SELECT title,subject,task_date,due_at,estimated_minutes,status,submitted_at,review_note FROM daily_learning_tasks WHERE school_id=$1 AND student_id=$2 ORDER BY task_date DESC,created_at DESC LIMIT 100",[req.user.schoolId,sid]),
  pool.query("SELECT subject,topic,started_at,ended_at,duration_seconds FROM learning_focus_sessions WHERE school_id=$1 AND student_id=$2 AND status='completed' ORDER BY started_at DESC LIMIT 50",[req.user.schoolId,sid])
 ]);res.json({attendance:attendance.rows,fees:fees.rows,assignments:assignments.rows,results:results.rows,study:study.rows,dailyTasks:dailyTasks.rows,trackedStudy:trackedStudy.rows});
});

// In-app notification center. Records are private to their recipient and school.
app.get("/api/notifications",async(req,res)=>{const q=await pool.query("SELECT id,title,body,category,link,read_at,created_at FROM user_notifications WHERE school_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 100",[req.user.schoolId,req.user.id]);res.json(q.rows);});
app.patch("/api/notifications/:id/read",async(req,res)=>{const q=await pool.query("UPDATE user_notifications SET read_at=COALESCE(read_at,NOW()) WHERE id=$1 AND school_id=$2 AND user_id=$3 RETURNING id,read_at",[req.params.id,req.user.schoolId,req.user.id]);if(!q.rowCount)return res.status(404).json({error:"Notification not found."});res.json(q.rows[0]);});
app.post("/api/notifications/read-all",async(req,res)=>{const q=await pool.query("UPDATE user_notifications SET read_at=NOW() WHERE school_id=$1 AND user_id=$2 AND read_at IS NULL",[req.user.schoolId,req.user.id]);res.json({updated:q.rowCount});});
app.post("/api/notifications",allow("admin","teacher"),async(req,res)=>{const {userId,title,body,category,link}=req.body||{};if(!Number.isInteger(Number(userId))||!String(title||'').trim())return res.status(400).json({error:"Choose a recipient and notification title."});const recipient=await pool.query("SELECT id FROM users WHERE id=$1 AND school_id=$2",[userId,req.user.schoolId]);if(!recipient.rowCount)return res.status(404).json({error:"Recipient not found in this school."});const q=await pool.query("INSERT INTO user_notifications(school_id,user_id,title,body,category,link) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",[req.user.schoolId,userId,String(title).trim().slice(0,160),String(body||'').slice(0,1000),String(category||'general').slice(0,40),String(link||'').slice(0,300)]);res.status(201).json(q.rows[0]);});

// Expanded school finance: fee plans, arrears summary and expense register.
app.get("/api/finance/summary",allow("admin"),async(req,res)=>{const sid=req.user.schoolId;const [fees,expenses,plans]=await Promise.all([
 pool.query("SELECT currency,COALESCE(SUM(amount),0)::numeric(14,2) billed,COALESCE(SUM(amount_paid),0)::numeric(14,2) collected,COALESCE(SUM(amount-amount_paid),0)::numeric(14,2) outstanding,COUNT(*)::int records,COUNT(*) FILTER(WHERE due_date<CURRENT_DATE AND amount>amount_paid)::int overdue FROM fee_records WHERE school_id=$1 GROUP BY currency",[sid]),
 pool.query("SELECT currency,COALESCE(SUM(amount),0)::numeric(14,2) total,COUNT(*)::int records FROM school_expenses WHERE school_id=$1 AND date_trunc('month',expense_date)=date_trunc('month',CURRENT_DATE) GROUP BY currency",[sid]),
 pool.query("SELECT COUNT(*)::int total,COUNT(*) FILTER(WHERE active)::int active FROM fee_structures WHERE school_id=$1",[sid])
]);res.json({fees:fees.rows,monthlyExpenses:expenses.rows,feeStructures:plans.rows[0]});});
app.get("/api/finance/structures",allow("admin"),async(req,res)=>{const q=await pool.query("SELECT f.*,c.name class_name FROM fee_structures f LEFT JOIN classes c ON c.id=f.class_id AND c.school_id=f.school_id WHERE f.school_id=$1 ORDER BY f.created_at DESC",[req.user.schoolId]);res.json(q.rows);});
app.post("/api/finance/structures",allow("admin"),async(req,res)=>{const {name,amount,currency,classId,academicYear,term,dueDate}=req.body||{};const n=Number(amount),code=String(currency||"MWK").trim().toUpperCase();if(!String(name||"").trim()||!Number.isFinite(n)||n<=0||n>9999999999.99)return res.status(400).json({error:"Enter a fee name and an amount greater than zero within the supported limit."});if(!/^[A-Z]{3}$/.test(code))return res.status(400).json({error:"Enter a valid three-letter currency code, such as MWK."});if(dueDate&&!isValidDate(dueDate))return res.status(400).json({error:"Enter a valid due date."});if(classId){const c=await pool.query("SELECT id FROM classes WHERE id=$1 AND school_id=$2",[classId,req.user.schoolId]);if(!c.rowCount)return res.status(404).json({error:"Class not found."});}const q=await pool.query("INSERT INTO fee_structures(school_id,name,amount,currency,class_id,academic_year,term,due_date,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *",[req.user.schoolId,String(name).trim().slice(0,160),n,code,classId||null,String(academicYear||"").slice(0,20),String(term||"").slice(0,80),dueDate||null,req.user.id]);res.status(201).json(q.rows[0]);});
app.post("/api/finance/structures/:id/apply",allow("admin"),async(req,res)=>{
 const client=await pool.connect();try{await client.query("BEGIN");
 const plan=await client.query("SELECT * FROM fee_structures WHERE id=$1 AND school_id=$2 AND active=TRUE FOR UPDATE",[req.params.id,req.user.schoolId]);
 if(!plan.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"Active fee plan not found."});}
 const f=plan.rows[0];
 const created=await client.query(`INSERT INTO fee_records(school_id,student_id,description,amount,currency,due_date,created_by)
 SELECT $1,u.id,$2,$3,$4,$5,$6 FROM users u
 WHERE u.school_id=$1 AND u.role='student' AND ($7::int IS NULL OR u.class_id=$7)
 AND NOT EXISTS(SELECT 1 FROM fee_records r WHERE r.school_id=$1 AND r.student_id=u.id AND r.description=$2 AND r.amount=$3 AND r.currency=$4 AND COALESCE(r.due_date,'1900-01-01'::date)=COALESCE($5,'1900-01-01'::date)) RETURNING id`,[req.user.schoolId,`${f.name}${f.academic_year?` · ${f.academic_year}`:''}${f.term?` · ${f.term}`:''}`,f.amount,f.currency,f.due_date,req.user.id,f.class_id]);
 await client.query("COMMIT");res.json({created:created.rowCount,message:`Fee records created for ${created.rowCount} students. Existing matching records were skipped.`});
 }catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
});
app.get("/api/finance/expenses",allow("admin"),async(req,res)=>{const q=await pool.query("SELECT * FROM school_expenses WHERE school_id=$1 ORDER BY expense_date DESC,created_at DESC LIMIT 500",[req.user.schoolId]);res.json(q.rows);});
app.post("/api/finance/expenses",allow("admin"),async(req,res)=>{const {description,category,amount,currency,expenseDate,reference,notes}=req.body||{};const n=Number(amount),code=String(currency||"MWK").trim().toUpperCase();if(typeof description!=="string"||!description.trim()||description.trim().length>180||!Number.isFinite(n)||n<=0||n>1000000000||Math.round(n*100)!==n*100||(expenseDate!==undefined&&expenseDate!==null&&expenseDate!==""&&!isValidDate(expenseDate))||(category!==undefined&&category!==null&&typeof category!=="string")||(reference!==undefined&&reference!==null&&typeof reference!=="string")||(notes!==undefined&&notes!==null&&typeof notes!=="string")||String(category||'General').length>80||String(reference||'').length>100||String(notes||'').length>1000)return res.status(400).json({error:"Enter a valid expense description, amount to two decimal places, date and text-only details within the field limits."});if(!/^[A-Z]{3}$/.test(code))return res.status(400).json({error:"Enter a valid three-letter currency code, such as MWK."});const q=await pool.query("INSERT INTO school_expenses(school_id,description,category,amount,currency,expense_date,reference,notes,recorded_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *",[req.user.schoolId,description.trim(),String(category||'General').trim(),n,code,expenseDate||new Date().toISOString().slice(0,10),String(reference||'').trim(),String(notes||'').trim(),req.user.id]);res.status(201).json(q.rows[0]);});

// Library catalogue and circulation.
app.get("/api/library/items",async(req,res)=>{const q=await pool.query("SELECT i.*,GREATEST(i.copies_available,0)::int available FROM library_items i WHERE i.school_id=$1 ORDER BY i.title LIMIT 500",[req.user.schoolId]);res.json(q.rows);});
app.post("/api/library/items",allow("admin","teacher"),async(req,res)=>{const {title,author,isbn,category,copies,shelfLocation}=req.body||{};const count=Number(copies||1);if(!String(title||'').trim()||!Number.isInteger(count)||count<1||count>10000)return res.status(400).json({error:"Enter a title and a valid number of copies."});const q=await pool.query("INSERT INTO library_items(school_id,title,author,isbn,category,copies_total,copies_available,shelf_location,created_by) VALUES($1,$2,$3,$4,$5,$6,$6,$7,$8) RETURNING *",[req.user.schoolId,String(title).trim().slice(0,200),String(author||'').slice(0,160),String(isbn||'').slice(0,40),String(category||'General').slice(0,80),count,String(shelfLocation||'').slice(0,80),req.user.id]);res.status(201).json(q.rows[0]);});
app.get("/api/library/loans",allow("admin","teacher"),async(req,res)=>{const q=await pool.query("SELECT l.*,i.title AS item_title,u.name AS borrower_name FROM library_loans l JOIN library_items i ON i.id=l.item_id JOIN users u ON u.id=l.borrower_id WHERE l.school_id=$1 ORDER BY l.issued_at DESC LIMIT 500",[req.user.schoolId]);res.json(q.rows);});
app.get("/api/library/my-loans",async(req,res)=>{const q=await pool.query("SELECT l.*,i.title AS item_title,i.author FROM library_loans l JOIN library_items i ON i.id=l.item_id WHERE l.school_id=$1 AND l.borrower_id=$2 ORDER BY l.issued_at DESC LIMIT 100",[req.user.schoolId,req.user.id]);res.json(q.rows);});
app.post("/api/library/loans",allow("admin","teacher"),async(req,res)=>{const {itemId,borrowerId,dueDate}=req.body||{};if(!isValidDate(String(dueDate||'')))return res.status(400).json({error:"Choose a valid return date."});const client=await pool.connect();try{await client.query("BEGIN");const item=await client.query("UPDATE library_items SET copies_available=copies_available-1 WHERE id=$1 AND school_id=$2 AND copies_available>0 RETURNING id",[itemId,req.user.schoolId]);const person=await client.query("SELECT id FROM users WHERE id=$1 AND school_id=$2 AND role IN ('student','teacher')",[borrowerId,req.user.schoolId]);if(!item.rowCount||!person.rowCount){await client.query("ROLLBACK");return res.status(400).json({error:"Available book or valid student/teacher not found."});}const q=await client.query("INSERT INTO library_loans(school_id,item_id,borrower_id,issued_by,due_at) VALUES($1,$2,$3,$4,$5) RETURNING *",[req.user.schoolId,itemId,borrowerId,req.user.id,dueDate]);await client.query("COMMIT");res.status(201).json(q.rows[0]);}catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}});
app.post("/api/library/loans/:id/return",allow("admin","teacher"),async(req,res)=>{const client=await pool.connect();try{await client.query("BEGIN");const loan=await client.query("UPDATE library_loans SET status='returned',returned_at=NOW() WHERE id=$1 AND school_id=$2 AND status='borrowed' RETURNING item_id",[req.params.id,req.user.schoolId]);if(!loan.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"Active loan not found."});}await client.query("UPDATE library_items SET copies_available=LEAST(copies_total,copies_available+1) WHERE id=$1 AND school_id=$2",[loan.rows[0].item_id,req.user.schoolId]);await client.query("COMMIT");res.json({returned:true});}catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}});

app.get("/api/audit-events",allow("admin"),async(req,res)=>{const q=await pool.query("SELECT a.id,a.action,a.entity_type,a.entity_id,a.details,a.created_at,u.name AS actor_name FROM audit_events a LEFT JOIN users u ON u.id=a.actor_id WHERE a.school_id=$1 ORDER BY a.created_at DESC LIMIT 300",[req.user.schoolId]);res.json(q.rows);});

// Serve the built React application from the same Render web service.
const clientDist = path.resolve(__dirname, "../../client/dist");
app.use(express.static(clientDist,{setHeaders(res,filePath){
  const base=path.basename(filePath);
  if(base==="index.html"||base==="service-worker.js"||base==="manifest.webmanifest")res.setHeader("Cache-Control","no-store, no-cache, must-revalidate, proxy-revalidate");
  else if(filePath.includes(`${path.sep}assets${path.sep}`))res.setHeader("Cache-Control","public, max-age=31536000, immutable");
}}));
app.get("*",(req,res)=>{
  if(req.path.startsWith("/api/")) return res.status(404).json({error:"API route not found."});
  res.setHeader("Cache-Control","no-store, no-cache, must-revalidate, proxy-revalidate");
  res.sendFile(path.join(clientDist,"index.html"),err=>{if(err)res.status(404).send("Acedia frontend has not been built yet.");});
});
app.use((err,_req,res,_next)=>{
  const status=err.code==="LIMIT_FILE_SIZE"?413:(err.message||"").startsWith("Unsupported file type")?400:(Number.isInteger(err.status)&&err.status>=400&&err.status<600?err.status:500);
  if(status>=500)console.error("Acedia request failed:",err);
  res.status(status).json({error:status>=500?"The server could not complete this request. Please try again.":(err.message||"Request failed.")});
});
// Render supplies PORT as a numeric TCP port. If a non-numeric value was
// accidentally configured in the dashboard, do not let Node interpret it
// as a named pipe (which makes Render report "No open ports detected").
const rawPort = String(process.env.PORT || "").trim();
const parsedPort = /^\d+$/.test(rawPort) ? Number(rawPort) : 10000;
const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535
  ? parsedPort
  : 10000;
if (rawPort && port === 10000 && rawPort !== "10000") {
  console.warn(`Invalid PORT value "${rawPort}". Falling back to TCP port 10000.`);
}
async function markExpiredSchoolSubscriptions(){
 try{
  const result=await pool.query("UPDATE school_subscriptions SET status='past_due',updated_by='Acedia automatic expiry job',updated_at=NOW() WHERE status='active' AND ends_at<CURRENT_DATE");
  if(result.rowCount)console.log(`Acedia subscription expiry job marked ${result.rowCount} school subscription(s) past due.`);
 }catch(error){console.error("Acedia subscription expiry job failed:",{code:error.code,message:error.message});}
}

if(!process.env.DATABASE_URL)throw new Error("DATABASE_URL is required before Acedia can start.");
if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32)throw new Error("JWT_SECRET must contain at least 32 characters.");
await initDb();
await markExpiredSchoolSubscriptions();
const subscriptionExpiryTimer=setInterval(markExpiredSchoolSubscriptions,60*60*1000);
subscriptionExpiryTimer.unref();
const server = app.listen(port, "0.0.0.0", () => {
  console.log(`Acedia API listening on 0.0.0.0:${port}`);
});
server.on("error", error => {
  console.error("Acedia failed to bind its HTTP port:", error);
  process.exit(1);
});

// Render and other process managers send SIGTERM during deploys/restarts.
// Stop accepting new requests, allow active requests to finish, then close
// PostgreSQL cleanly so in-flight transactions are not cut off unnecessarily.
let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Acedia received ${signal}; beginning graceful shutdown.`);
  const forceExit = setTimeout(() => {
    console.error("Acedia graceful shutdown timed out; forcing process exit.");
    process.exit(1);
  }, 10000);
  forceExit.unref();
  server.close(async error => {
    try {
      await pool.end();
      if (error) {
        console.error("Acedia HTTP server shutdown failed:", error);
        process.exitCode = 1;
      } else {
        console.log("Acedia HTTP server and PostgreSQL pool closed cleanly.");
      }
    } catch (poolError) {
      console.error("Acedia PostgreSQL pool shutdown failed:", poolError);
      process.exitCode = 1;
    } finally {
      clearTimeout(forceExit);
    }
  });
  // Do not leave idle keep-alive sockets holding a Render deploy open.
  if (typeof server.closeIdleConnections === "function") server.closeIdleConnections();
}
process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));
