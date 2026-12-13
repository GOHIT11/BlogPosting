# 📝 BlogSphere

A full-stack blogging platform built with **React + Vite** on the frontend and **Node.js + Express + MongoDB** on the backend. BlogSphere allows users to register, log in, create posts with image uploads, interact with other users' profiles, and toggle between dark & light themes.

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
| MongoDB + Mongoose | 9.x |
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
├── models/
│   ├── User.js               # User schema (name, email, password, bio, avatar)
│   └── Post.js               # Post schema (title, content, image, tags, author)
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

Use Node.js 24, npm, and a local MongoDB instance. Copy `.env.example` to `.env` and set `MONGODB_URI` and `JWT_SECRET`. Generate a fresh signing secret with:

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

1. Create a MongoDB Atlas database user scoped to the application database. Use the Atlas URI for that database, including its database name in the connection string.
2. Connect this repository as a Render Blueprint and provide the URI as the secret `MONGODB_URI`. Render generates `JWT_SECRET`. Grant Atlas network access to the Render service's listed outbound IP ranges.
3. After the deployment reports healthy, open `/api/health`, then register, sign in, publish a post, reload the post URL, and delete the post from My Posts.

For an equivalent local production build, run `npm ci --prefix react-app --include=dev`, `npm run build`, and `npm start`. Use a fresh JWT secret for deployment. The signing key used by the original application was committed to the repository and is unsuitable for deployment. Existing sessions signed with that key must sign in again.

### Tests

Run `npm test` for API contract checks. Set `TEST_MONGODB_URI` to a test-only MongoDB server to run the database integration test. The test creates and removes its own randomly named database. Run `npm --prefix react-app run lint` and `npm run build` to check the frontend.

## 🔑 API Endpoints

All routes are under `/api`. Protected routes require the bearer token returned by login.

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | MongoDB readiness |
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
