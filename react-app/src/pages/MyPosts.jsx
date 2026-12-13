import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../config";
import Sidebar from "../components/Sidebar";
import "./MyPosts.css";

function MyPosts({ user }) {
    const [posts, setPosts] = useState(null);
    const [error, setError] = useState("");

    useEffect(() => {
        const controller = new AbortController();
        apiRequest(`/user/posts/${encodeURIComponent(user.username)}`, { signal: controller.signal })
            .then(setPosts)
            .catch(() => {
                if (!controller.signal.aborted) setError("Could not load your posts. Refresh to try again.");
            });
        return () => controller.abort();
    }, [user.username]);

    const handleDelete = async (id) => {
        if (!window.confirm("Delete this post?")) return;
        setError("");
        try {
            await apiRequest(`/post/${id}`, { method: "DELETE", auth: true });
            setPosts(posts => posts.filter(post => post._id !== id));
        } catch (error) {
            setError(error.status ? error.message : "Could not delete the post. Please try again.");
        }
    };

    if (!posts && !error) return <div className="loading">Loading your posts...</div>;

    return (
        <div className="my-posts-layout">
            <Sidebar user={user} />

            <div className="my-posts-feed">
                <div className="my-posts-header">
                    <h1 className="my-posts-title">My Posts</h1>
                    <Link to="/create" className="new-post-btn">+ New Post</Link>
                </div>

                {error && <p role="alert">{error}</p>}
                {posts && (posts.length === 0 ? (
                    <div className="empty-posts">
                        <div className="empty-icon">✍️</div>
                        <h2 className="empty-heading">No posts yet</h2>
                        <p className="empty-sub">You haven't published anything yet. Share your first story with the world!</p>
                        <Link to="/create" className="create-first-btn">Create Your First Post</Link>
                    </div>
                ) : (
                    <div className="my-posts-list">
                        {posts.map(post => (
                            <div key={post._id} className="my-post-card">
                                <div className="my-post-card-header">
                                    <div className="my-post-meta">
                                        {post.title && <h2 className="my-post-title">{post.title}</h2>}
                                        <div className="my-post-date">
                                            {new Date(post.createdAt).toLocaleDateString('en-US', {
                                                month: 'long', day: 'numeric', year: 'numeric'
                                            })}
                                        </div>
                                    </div>
                                    <div className="my-post-actions">
                                        <Link to={`/post/${post._id}`} className="mp-action-btn view-btn">View</Link>
                                        <button className="mp-action-btn delete-btn" onClick={() => handleDelete(post._id)}>Delete</button>
                                    </div>
                                </div>

                                {/* Image (if any) */}
                                {post.imageUrl && (
                                    <div className="post-card-image-wrapper" style={{ marginTop: '10px', marginBottom: '10px', borderRadius: '8px', overflow: 'hidden' }}>
                                        <img src={post.imageUrl} alt={post.title} style={{ width: '100%', maxHeight: '300px', objectFit: 'cover', display: 'block' }} />
                                    </div>
                                )}

                                <p className="my-post-content">
                                    {post.content.length > 180
                                        ? `${post.content.substring(0, 180)}...`
                                        : post.content}
                                </p>

                                <div className="my-post-stats">
                                    <span>❤️ {post.likes || 0} likes</span>
                                    <span>💬 {post.comments?.length || 0} comments</span>
                                </div>
                            </div>
                        ))}
                    </div>
                ))}
            </div>
        </div>
    );
}

export default MyPosts;
