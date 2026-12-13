import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../config";
import Sidebar from "../components/Sidebar";
import "./CreatePost.css";

const ALL_TAGS = [
    "Cricket", "Movies", "F1", "Robotics", "Studies",
    "Technology", "Music", "Travel", "Food", "Fitness",
    "Gaming", "Science", "Art", "Fashion", "Photography",
    "Nature", "Books", "Sports", "Business", "Health"
];

function CreatePost({ user }) {
    const [title, setTitle] = useState("");
    const [content, setContent] = useState("");
    const [selectedTags, setSelectedTags] = useState([]);
    const [image, setImage] = useState(null);
    const [error, setError] = useState("");
    const [publishing, setPublishing] = useState(false);
    const [showAttachPanel, setShowAttachPanel] = useState(false);
    const [isDragging, setIsDragging] = useState(false);

    const fileInputRef = useRef(null);
    const navigate = useNavigate();

    /* ---- Tag Handling ---- */
    const toggleTag = (tag) => {
        setSelectedTags(prev =>
            prev.includes(tag)
                ? prev.filter(t => t !== tag)
                : prev.length < 3 ? [...prev, tag] : prev
        );
    };

    /* ---- Media Handling ---- */
    const handleMediaSelect = async (files) => {
        const file = files[0];
        if (!file) return;
        setError("");
        const imageType = /^image\/(png|jpeg|gif|webp|avif)$/;
        if (files.length !== 1 || !imageType.test(file.type) || file.size > 2 * 1024 * 1024) {
            setError("Choose one PNG, JPEG, GIF, WebP, or AVIF image up to 2 MB.");
            return;
        }
        try {
            const reader = new FileReader();
            const url = await new Promise((resolve, reject) => {
                reader.onload = () => resolve(reader.result);
                reader.onerror = reject;
                reader.readAsDataURL(file);
            });
            setImage({ url, name: file.name });
        } catch {
            setError("Could not read that image.");
        }
    };

    const handleDrop = (event) => {
        event.preventDefault();
        setIsDragging(false);
        handleMediaSelect(event.dataTransfer.files);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (!title.trim() || !content.trim() || selectedTags.length === 0) {
            setError("Enter a title, some content, and at least one topic.");
            return;
        }
        setError("");
        setPublishing(true);
        try {
            await apiRequest("/createPost", {
                method: "POST", auth: true,
                json: { title, content, tags: selectedTags, imageUrl: image?.url },
            });
            navigate("/home");
        } catch (error) {
            setError(error.status ? error.message : "Could not publish. Your draft is still here.");
        } finally {
            setPublishing(false);
        }
    };

    return (
        <div className="create-post-layout">
            <Sidebar user={user} setUser={() => { }} />

            <div className="create-post-container">
                {/* Animated Background Mesh */}
                <div className="create-hero-mesh">
                    <div className="mesh-orb orb1" />
                    <div className="mesh-orb orb2" />
                    <div className="mesh-orb orb3" />
                </div>

                {/* Header */}
                <div className="create-post-header">
                    <button className="back-button-create" onClick={() => navigate("/home")}>
                        <span className="back-icon">←</span> Back
                    </button>
                    <h1 className="create-post-title">Create Story</h1>
                </div>

                <form onSubmit={handleSubmit} className="create-post-form">
                    <div className="create-post-left">
                        {/* Title */}
                        <div className="form-group title-group">
                            <input
                                type="text"
                                value={title}
                                onChange={e => setTitle(e.target.value)}
                                className="title-input-neat"
                                placeholder="Title"
                                autoComplete="off"
                            />
                        </div>

                        {/* Content */}
                        <div className="form-group content-group">
                            <textarea
                                value={content}
                                onChange={e => setContent(e.target.value)}
                                className="content-textarea-neat"
                                rows={12}
                                placeholder="Tell your story..."
                            />
                        </div>
                    </div>

                    <div className="create-post-right">
                        {/* Premium Tag Selector */}
                        <div className="form-group tags-group">
                            <div className="tags-header">
                                <label className="form-label-neat">Topics</label>
                                <span className="tag-hint-neat">Select up to 3 topics to help readers find your post.</span>
                            </div>
                            <div className="tags-selector-neat">
                                {ALL_TAGS.map(tag => (
                                    <button
                                        key={tag}
                                        type="button"
                                        className={`tag-pill ${selectedTags.includes(tag) ? "selected" : ""}`}
                                        onClick={() => toggleTag(tag)}
                                    >
                                        {tag}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* ---- Attachment Preview (only shown when files added) ---- */}
                        {image && (
                            <div className="media-preview-grid-neat">
                                <div className="media-preview-item-neat">
                                    <img src={image.url} alt={image.name} className="preview-media-neat" />
                                    <button type="button" className="remove-media-btn-neat"
                                        aria-label="Remove image" onClick={() => setImage(null)}>✕</button>
                                </div>
                            </div>
                        )}

                        {/* ---- Attach panel (drag & drop) ---- */}
                        {showAttachPanel && (
                            <div
                                className={`attach-drop-zone-neat ${isDragging ? "dragging" : ""}`}
                                onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                                onDragLeave={() => setIsDragging(false)}
                                onDrop={handleDrop}
                                onClick={() => fileInputRef.current.click()}
                            >
                                <div className="attach-drop-content-neat">
                                    <span className="attach-drop-icon-neat">
                                        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                            <polyline points="17 8 12 3 7 8" />
                                            <line x1="12" y1="3" x2="12" y2="15" />
                                        </svg>
                                    </span>
                                    <span className="attach-drop-title-neat">Upload Image</span>
                                    <span className="attach-drop-text-neat">
                                        {isDragging ? "Drop your image here" : "One image, up to 2 MB"}
                                    </span>
                                </div>
                            </div>
                        )}

                        {/* Hidden file input */}
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/gif,image/webp,image/avif"
                            style={{ display: "none" }}
                            onChange={event => {
                                handleMediaSelect(event.target.files);
                                event.target.value = "";
                            }}
                        />

                        {error && <p role="alert">{error}</p>}
                        {/* Actions */}
                        <div className="form-actions-neat">
                            {/* Pin / attach toggle */}
                            <button
                                type="button"
                                className={`pin-btn-neat ${showAttachPanel ? "pin-active" : ""}`}
                                onClick={() => setShowAttachPanel(p => !p)}
                                title="Attach image"
                            >
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                                </svg>
                                {image && (
                                    <span className="pin-badge-neat">1</span>
                                )}
                            </button>

                            <div className="form-actions-right-neat">
                                <button type="submit" className="publish-button-neat" disabled={publishing}>
                                    {publishing ? "Publishing…" : "Publish"}
                                </button>
                            </div>
                        </div>
                    </div>
                </form>
            </div>

            <div className="create-post-spacer" />
        </div>
    );
}

export default CreatePost;
