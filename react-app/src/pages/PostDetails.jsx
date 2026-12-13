import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { apiRequest } from "../config";
import Sidebar from "../components/Sidebar";
import "./PostDetails.css";

function PostDetails({ user }) {
    const { id } = useParams();
    const navigate = useNavigate();
    const [post, setPost] = useState(null);
    const [loading, setLoading] = useState(true);
    const [liked, setLiked] = useState(false);
    const [likes, setLikes] = useState(0);
    const [error, setError] = useState("");

    useEffect(() => {
        const controller = new AbortController();
        apiRequest(`/post/${encodeURIComponent(id)}`, { signal: controller.signal })
            .then(data => {
                setPost(data);
                setLikes(data.likes || 0);
                setLiked(false);
            })
            .catch(error => {
                if (!controller.signal.aborted) {
                    setPost(null);
                    setError(error.status === 404 ? "Post not found." : "Could not load the post. Refresh to try again.");
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [id]);

    const handleLike = () => {
        if (!liked) {
            setLikes(likes + 1);
            setLiked(true);
        } else {
            setLikes(likes - 1);
            setLiked(false);
        }
    };

    if (loading) return <div className="loading">Loading post...</div>;
    if (!post) return <div role="alert" className="error">{error}</div>;

    return (
        <div className="post-details-layout">
            <Sidebar user={user} />

            <div className="post-details-container">
                <button className="back-button" onClick={() => navigate("/home")}>
                    ← Back to Feed
                </button>

                <article className="post-article">
                    <header className="post-header">
                        <h1 className="post-full-title">{post.title}</h1>

                        <div className="post-author-section">
                            <div className="author-avatar-large">
                                {post.author?.charAt(0).toUpperCase()}
                            </div>
                            <div className="author-details">
                                <div className="author-name-large">{post.author}</div>
                                <div className="post-date-large">
                                    {new Date(post.createdAt).toLocaleDateString('en-US', {
                                        month: 'long',
                                        day: 'numeric',
                                        year: 'numeric'
                                    })}
                                </div>
                            </div>
                        </div>
                    </header>

                    {post.imageUrl && (
                        <div className="post-image-full" style={{ marginBottom: '20px', borderRadius: '12px', overflow: 'hidden' }}>
                            <img src={post.imageUrl} alt={post.title} style={{ width: '100%', maxHeight: '500px', objectFit: 'cover', display: 'block' }} />
                        </div>
                    )}

                    <div className="post-content-full">
                        {post.content.split('\n').map((paragraph, index) => (
                            paragraph.trim() && <p key={index}>{paragraph}</p>
                        ))}
                    </div>

                    <div className="post-actions">
                        <button
                            className={`like-button ${liked ? 'liked' : ''}`}
                            onClick={handleLike}
                        >
                            {liked ? '❤️' : '🤍'} {likes} {likes === 1 ? 'Like' : 'Likes'}
                        </button>
                    </div>
                </article>
            </div>

            <div className="post-details-spacer"></div>
        </div>
    );
}

export default PostDetails;
