# 📝 BlogSphere

A full-stack blogging platform built with **React + Vite** on the frontend and **Node.js + Express + MySQL** on the backend. BlogSphere allows users to register, log in, create posts with image uploads, manage their own posts, and toggle between dark & light themes.

---

## 🚀 Live Demo

> Coming soon — deploy the frontend and API together on Render

---

## 📸 Features

- 🔐 **User Authentication** — Register & Login with JWT-based auth and bcrypt password hashing
- 📝 **Create Posts** — Write blog posts with title, content, tags, and image uploads
- 🏠 **Home Feed** — Browse all posts from all users in a dynamic feed
- 👤 **User Profiles** — View your profile and post count. Profile display preferences are stored in your browser.
- 📂 **My Posts** — View, manage, and delete your own posts
- ⚙️ **Settings** — Update your username and password
- 🌗 **Dark / Light Theme** — Global theme toggle persisted across the app
- 📱 **Responsive Design** — Works seamlessly on desktop and mobile

---

## 🛠️ Tech Stack

### Frontend
| Technology | Version |
|---|---|
| React | 19.x |
| Vite | 7.x |
| React Router DOM | 7.x |
| React DatePicker | 9.x |
| Vanilla CSS | — |

### Backend
| Technology | Version |
|---|---|
| Node.js | LTS |
| Express | 5.x |
| MySQL / TiDB + mysql2 | MySQL 8.0+ |
| JSON Web Token (JWT) | 9.x |
| bcryptjs | 3.x |

---

## 📁 Project Structure

```
BlogPosting/
│
├── index.js                  # Express backend entry point
├── package.json              # Backend dependencies
├── seed.js                   # Database seeder script
│
├── db.js                     # MySQL schema and queries
├── scripts/import-mongodb.js  # One-time import from MongoDB JSON exports
├── render.yaml                # Production deployment blueprint
│
└── react-app/                # Frontend (React + Vite)
    ├── index.html
    ├── vite.config.js
    ├── src/
    │   ├── App.jsx            # Root component with routing
    │   ├── config.js          # API base URL config
    │   ├── contexts/          # React context (Auth, Theme)
    │   ├── components/
    │   │   ├── Navbar.jsx
    │   │   ├── Sidebar.jsx
    │   │   ├── RightSidebar.jsx
    │   │   ├── PostCreationBox.jsx
    │   │   └── ThemeToggle.jsx
    │   └── pages/
    │       ├── Home.jsx           # Main feed
    │       ├── Login_page.jsx     # Login
    │       ├── Regestration_page.jsx  # Register
    │       ├── CreatePost.jsx     # New post form
    │       ├── PostDetails.jsx    # Single post view
    │       ├── Profile.jsx        # User profile
    │       ├── MyPosts.jsx        # My posts management
    │       └── Settings.jsx       # Account settings
```

---

## ⚙️ Getting Started

### Local development

Use Node.js 24, npm, and MySQL 8.0 or later. Create an empty `blogsphere` database and a MySQL user with access to just that schema. The app creates its tables on startup. The user needs `CREATE`, `SELECT`, `INSERT`, `UPDATE`, and `DELETE` for this schema, plus `REFERENCES` on MySQL to create the post ownership constraint.

Copy `.env.example` to `.env` and set `MYSQL_URL` and `JWT_SECRET`. The URL takes the form `mysql://USER:PASSWORD@HOST:PORT/DATABASE`. Percent-encode special characters in the username or password. The example disables TLS for local development. Use TLS for a hosted database.

Generate a fresh signing secret with:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

```bash
npm ci
npm ci --prefix react-app
npm start
```

In a second terminal, run `npm --prefix react-app run dev` and open http://localhost:5173. Vite forwards requests under `/api` to Express at port 3000 by default. If you change `PORT`, export the same port in the Vite process.

### Production and Render

`render.yaml` defines one web service. Express serves both the built frontend and the API on the same URL, with a fallback for direct visits to React routes.

1. Create an empty `blogsphere` database on MySQL or a **MySQL-compatible** TiDB Cloud instance. Use the MySQL connection host, port, and user from the database dashboard. TiDB Cloud Starter typically uses port `4000` and lists the exact username to use on its connection screen.
2. Connect this repository as a Render Blueprint and supply the connection URL as the secret `MYSQL_URL`. Render generates `JWT_SECRET`, and the Blueprint enables TLS verification. Add Render's outgoing IP ranges to the database access list if your provider requires it.
3. After the deployment reports healthy, open `/api/health`, then register, sign in, publish a post, reload the post URL, and delete the post from My Posts.

For an equivalent local production build, run `npm ci --prefix react-app --include=dev`, `npm run build`, and `npm start`. Use a fresh JWT secret for deployment. The signing key used by the original application was committed to the repository and is unsuitable for deployment. Existing sessions signed with that key must sign in again.

### Import existing MongoDB data

For a fresh deployment, leave the SQL database empty. To move existing data, stop writes to the old app, keep a backup, and export the MongoDB `users` and `posts` collections as Extended JSON using MongoDB Compass or `mongoexport`. Keep the original IDs and all fields. Save these exports outside the Git checkout as they contain account data.

Before routing traffic to the new app, set `MYSQL_URL` for an empty target database and run:

```bash
npm run migrate:mongo -- /path/to/users.json /path/to/posts.json
```

The importer accepts JSON arrays or newline-delimited JSON. It keeps users' and posts' original IDs, hashes legacy plaintext passwords, and inserts data in one transaction. It refuses to import into a database that already has blog data. Verify the imported counts, login, and a link to an existing post before switching traffic. The importer only reads the export files.

### Tests and local demo data

Run `npm test` for API contract checks. Set `TEST_MYSQL_URL` to a dedicated MySQL test server URL to run the integration test. It creates and removes a randomly named database on that server. Set `TEST_MYSQL_SSL=false` for loopback-only tests without TLS. Run `npm --prefix react-app run lint` and `npm run build` to check the frontend.

To populate a separate empty local database with demo data, set `SEED_DEMO_PASSWORD` and run `npm run seed`.

## 🔑 API Endpoints

All routes are under `/api`. Protected routes require the bearer token returned by login.

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | MySQL readiness |
| POST | `/register` | Register a user |
| POST | `/login` | Sign in |
| GET | `/me` | Read the signed-in account |
| GET | `/posts` | List posts |
| GET | `/post/:id` | Read a post |
| GET | `/user/posts/:username` | List posts by author |
| POST | `/createPost` | Publish a post as the signed-in account |
| DELETE | `/post/:id` | Delete a post you own |
| PUT | `/update-username` | Change your username |
| PUT | `/update-password` | Change your password |

---

## 🌗 Dark / Light Theme

BlogSphere supports a global theme toggle. The selected theme is persisted in `localStorage` and applied via CSS variables across all pages — including login, registration, home, profile, settings, and post creation.

---



## 👤 Authors

- **GOHIT11**  
  GitHub: [@GOHIT11](https://github.com/GOHIT11)  
  Role: Development 

- **akmal-07**  
  GitHub: [@akmal-07](https://github.com/akmal-07)  
  Role: Testing, Refactoring & Documentation  

- **saiharshagodavarthi**  
  GitHub: [@saiharshagodavarthi](https://github.com/saiharshagodavarthi)  
  Role: Project Lead  

- **pavanguvvala**  
  GitHub: [@pavanguvvala](https://github.com/pavanguvvala)  
  Role: Development  

---


> ⭐ If you like this project, give it a star on GitHub!
