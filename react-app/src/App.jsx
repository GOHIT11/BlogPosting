import { useState, useEffect } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useParams } from "react-router-dom";
import { ThemeProvider } from "./contexts/ThemeContext";
import Registration_page from "./pages/Regestration_page";
import Login_page from "./pages/Login_page";
import Home from "./pages/Home";
import CreatePost from "./pages/CreatePost";
import PostDetails from "./pages/PostDetails";
import MyPosts from "./pages/MyPosts";
import Profile from "./pages/Profile";
import Settings from "./pages/Settings";
import ThemeToggle from "./components/ThemeToggle";
import { apiRequest } from "./config";
import "./App.css";

function PostDetailsRoute({ user }) {
  const { id } = useParams();
  return <PostDetails key={id} user={user} />;
}

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem("token")));

  useEffect(() => {
    if (!localStorage.getItem("token")) return;
    const controller = new AbortController();
    apiRequest("/me", { auth: true, signal: controller.signal })
      .then(account => {
        if (controller.signal.aborted) return;
        localStorage.setItem("user", JSON.stringify(account));
        setUser(account);
      })
      .catch(error => {
        if (error.status === 401) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  if (loading) return <p role="status">Loading BlogSphere…</p>;

  return (
    <ThemeProvider>
      <Router>
        <div className="App">
          <ThemeToggle />
          <Routes>
            <Route path="/" element={user ? <Navigate to="/home" /> : <Login_page setUser={setUser} />} />
            <Route path="/home" element={user ? <Home user={user} /> : <Navigate to="/" />} />
            <Route path="/login" element={user ? <Navigate to="/home" /> : <Login_page setUser={setUser} />} />
            <Route path="/register" element={<Registration_page />} />
            <Route
              path="/create"
              element={user ? <CreatePost user={user} /> : <Navigate to="/" />}
            />
            <Route path="/post/:id" element={user ? <PostDetailsRoute user={user} /> : <Navigate to="/" />} />
            <Route path="/my-posts" element={user ? <MyPosts user={user} /> : <Navigate to="/" />} />
            <Route path="/profile" element={user ? <Profile user={user} /> : <Navigate to="/" />} />
            <Route path="/settings" element={user ? <Settings user={user} setUser={setUser} /> : <Navigate to="/" />} />
          </Routes>
        </div>
      </Router>
    </ThemeProvider>
  );
}

export default App;
