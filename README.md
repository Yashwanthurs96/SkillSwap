# SkillSwap – Peer Skill Exchange and Mentoring Platform

**Live site:** https://skillswap-sjbit.netlify.app

SkillSwap pairs students of the same college so they can teach and learn subjects from each other. Every session is confirmed with a one-time check-in code, and progress is measured with a short quiz before and after each pair.

Community/Societal Project (25PRJS03), Problem Statement 17: Youth Mentoring Programmes.
SJB Institute of Technology, Dept. of CSE, III Semester, Section D, Batch 09.

## Team
| USN | Name |
|---|---|
| 1JB25CS163 | Sanjana K |
| 1JB25CS186 | Soujanya R |
| 1JB25CS203 | Tejas T K |
| 1JB25CS212 | Yashwanth Urs M S |

**Guide:** Mrs. Manjula H S

## Features
- Sign in with the college Microsoft account, or a SkillSwap password approved by a coordinator
- Choose at least one subject to learn and one to teach; take a short quiz
- Automatic matching of classmates (same semester first), or pairs created by a coordinator
- Sessions confirmed with a 6-digit check-in code
- Study circles and an anonymous doubts board
- Credits for sessions taught and helpful answers
- Coordinator admin panel: approvals, students, pairs, content, announcements and an activity log
- Guide view with programme results
- Works on phones and laptops

## Built with
HTML, CSS and JavaScript · Firebase Authentication · Cloud Firestore and Security Rules · Microsoft Entra ID sign-in · Netlify hosting

## Files
| File | What it is |
|---|---|
| `index.html`, `css/`, `js/` | The website |
| `js/config.js` | Firebase project settings (public by design; access is controlled by the rules) |
| `firestore.rules` | Database security rules |
| `_redirects` | Netlify rule that serves the sign-in handler from our own domain |
| `SETUP GUIDE.txt` | How to set up Firebase, Microsoft sign-in and Netlify |
