import jwt from "jsonwebtoken";
import { pool } from "./db.js";

export function signToken(user) {
  return jwt.sign({ id:user.id, schoolId:user.school_id, role:user.role, name:user.name, email:user.email, sessionVersion:Number(user.session_version||0) }, process.env.JWT_SECRET, { expiresIn:"12h" });
}

export async function auth(req,res,next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i,"");
  if (!token) return res.status(401).json({error:"Please sign in."});
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); }
  catch { return res.status(401).json({error:"Your session has expired or is no longer valid. Please sign in again."}); }
  // Platform-owner sessions use separate environment credentials and do not
  // correspond to a school user row.
  if (req.user.platformAdmin === true) return next();
  try {
    const current = await pool.query("SELECT role,session_version FROM users WHERE id=$1 AND school_id=$2",[req.user.id,req.user.schoolId]);
    // Re-check the live role as well as the session version. This prevents an
    // old signed token from retaining permissions after an account role change.
    if (!current.rowCount || current.rows[0].role !== req.user.role || Number(current.rows[0].session_version||0) !== Number(req.user.sessionVersion||0)) {
      return res.status(401).json({error:"Your session is no longer valid. Please sign in again."});
    }
  } catch (error) {
    console.error("Acedia session validation failed:",{code:error.code,message:error.message});
    return res.status(503).json({error:"Acedia cannot verify your session because the database is temporarily unavailable. Please try again shortly."});
  }
  next();
}

export function platformAuth(req,res,next) {
  if (req.user?.role !== "platform_admin" || req.user?.platformAdmin !== true) {
    return res.status(403).json({error:"Platform administrator access required."});
  }
  next();
}
export function allow(...roles) {
  return (req,res,next) => roles.includes(req.user.role) ? next() : res.status(403).json({error:"You do not have permission to do that."});
}
