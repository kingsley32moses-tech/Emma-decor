# Acedia Role Workspace Organization — Round 50

## Scope
This update reorganizes the authenticated sidebar into explicit, role-specific navigation groups. It is a presentation/navigation change only: it does not change authentication, API authorization, database records, billing, or deployment configuration.

## Changes
- Student navigation is grouped into Home, Connect, My Learning, and Account.
- Teacher navigation is grouped into Home, Teaching, My Classes, School Community, and Resources & Account.
- School administrator navigation is grouped into Home, School & People, Academics, Learning & Community, Operations & Finance, and Account.
- Parent navigation is grouped into Home, School Connection, Learning & Resources, and Account.
- Navigation labels are shorter and task-oriented; role-specific page visibility is preserved.
- Search copy now accurately describes its destination: people, groups, and schools in Discover.
- Sidebar sections have clearer visual separation, consistent spacing, and more comfortable mobile tap targets.

## Safety and preservation
- No database schema or records were changed.
- No authentication or subscription logic was changed.
- No server routes or permissions were changed.
- No live deployment or GitHub push was performed.

## Verification
- Source audit: 204 static checks passed.
- Role workflow audit: 67 static checks passed.
- Regression tests: 18/18 passed.
- Production build: not run successfully in this environment because project dependencies (including Vite) are not installed. Live role-account/browser testing remains required.
