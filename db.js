const { randomUUID } = require('node:crypto');
const mysql = require('mysql2/promise');

const selectPost = `
    SELECT p.id AS _id, p.title, p.content, COALESCE(u.username, p.author) AS author,
           p.tags, p.image_url AS imageUrl, p.created_at AS createdAt, p.likes, p.comments
    FROM posts p LEFT JOIN users u ON u.id = p.author_id
`;

function connectionOptions(uri, tls = true) {
    let url;
    try {
        url = new URL(uri);
        if (url.protocol !== 'mysql:' || !url.hostname || !url.username || !url.pathname.slice(1)) {
            throw new Error('Invalid MySQL URL');
        }
        return {
            host: url.hostname.replace(/^\[|\]$/g, ''),
            port: url.port ? Number(url.port) : 3306,
            user: decodeURIComponent(url.username),
            password: decodeURIComponent(url.password),
            database: decodeURIComponent(url.pathname.slice(1)),
            ssl: tls ? { rejectUnauthorized: true, verifyIdentity: true } : undefined,
            charset: 'utf8mb4',
            timezone: 'Z',
            connectTimeout: 10000,
        };
    } catch {
        throw new Error('Set a valid MYSQL_URL with a MySQL host, user, and database name.');
    }
}

async function transaction(pool, operation) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const result = await operation(connection);
        await connection.commit();
        return result;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

function publicPost(row) {
    return {
        ...row,
        tags: typeof row.tags === 'string' ? JSON.parse(row.tags) : row.tags,
        comments: typeof row.comments === 'string' ? JSON.parse(row.comments) : row.comments ?? [],
    };
}

async function insertUser(connection, { id = randomUUID(), username, email, password, dob = null }) {
    await connection.execute(
        'INSERT INTO users (id, username, email, password, dob) VALUES (?, ?, ?, ?, ?)',
        [id, username, email, password, dob],
    );
    return id;
}

async function insertPost(connection, {
    id = randomUUID(), title, content, author, authorId = null, tags = [], imageUrl = null,
    createdAt = new Date(), likes = 0, comments = [],
}) {
    await connection.execute(
        `INSERT INTO posts (id, title, content, author, author_id, tags, image_url, created_at, likes, comments)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, title, content, author, authorId, JSON.stringify(tags), imageUrl, createdAt, likes, JSON.stringify(comments)],
    );
    return id;
}

function createDatabase(uri, { tls = true } = {}) {
    const pool = mysql.createPool({
        ...connectionOptions(uri, tls),
        connectionLimit: 5,
        queueLimit: 20,
    });

    return {
        async initialize() {
            await pool.query(`
                CREATE TABLE IF NOT EXISTS users (
                    id VARCHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
                    username VARCHAR(255) NOT NULL UNIQUE,
                    email VARCHAR(255) NOT NULL UNIQUE,
                    password VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
                    dob DATETIME(3)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin
            `);
            await pool.query(`
                CREATE TABLE IF NOT EXISTS posts (
                    id VARCHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
                    title MEDIUMTEXT NOT NULL,
                    content MEDIUMTEXT NOT NULL,
                    author VARCHAR(255) NOT NULL,
                    author_id VARCHAR(36) CHARACTER SET ascii COLLATE ascii_bin,
                    tags JSON NOT NULL,
                    image_url MEDIUMTEXT,
                    created_at DATETIME(3) NOT NULL,
                    likes INT UNSIGNED NOT NULL DEFAULT 0,
                    comments JSON NOT NULL,
                    INDEX posts_created (created_at, id),
                    INDEX posts_author_id (author_id, created_at),
                    INDEX posts_legacy_author (author, author_id),
                    CONSTRAINT posts_author_fk FOREIGN KEY (author_id) REFERENCES users (id)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin
            `);
        },
        async isReady() {
            try {
                await pool.query({ sql: 'SELECT 1', timeout: 2000 });
                return true;
            } catch {
                return false;
            }
        },
        close: () => pool.end(),
        createUser: data => insertUser(pool, data),
        async findUserById(id) {
            const [rows] = await pool.execute('SELECT id, username, email FROM users WHERE id = ?', [id]);
            return rows[0];
        },
        async findUserByName(username) {
            const [rows] = await pool.execute('SELECT id, username, email, password FROM users WHERE username = ?', [username]);
            return rows[0];
        },
        async findPassword(id) {
            const [rows] = await pool.execute('SELECT password FROM users WHERE id = ?', [id]);
            return rows[0]?.password;
        },
        async updatePassword(id, expected, replacement) {
            const [result] = await pool.execute(
                'UPDATE users SET password = ? WHERE id = ? AND BINARY password = BINARY ?',
                [replacement, id, expected],
            );
            return result.affectedRows > 0;
        },
        async renameUser(id, expectedName, newName) {
            return transaction(pool, async connection => {
                const [result] = await connection.execute(
                    'UPDATE users SET username = ? WHERE id = ? AND username = ?', [newName, id, expectedName],
                );
                if (!result.affectedRows) return false;
                await connection.execute(
                    'UPDATE posts SET author_id = ? WHERE author_id IS NULL AND author = ?', [id, expectedName],
                );
                return true;
            });
        },
        async createPost(data) {
            const id = await insertPost(pool, data);
            return this.findPost(id);
        },
        async findPost(id) {
            const [rows] = await pool.execute(`${selectPost} WHERE p.id = ?`, [id]);
            return rows[0] && publicPost(rows[0]);
        },
        async listPosts() {
            const [rows] = await pool.query(`${selectPost} ORDER BY p.created_at DESC, p.id DESC`);
            return rows.map(publicPost);
        },
        async listAuthorPosts(username) {
            const [rows] = await pool.execute(`
                ${selectPost}
                WHERE u.username = ? OR (p.author_id IS NULL AND p.author = ?)
                ORDER BY p.created_at DESC, p.id DESC
            `, [username, username]);
            return rows.map(publicPost);
        },
        async deleteOwnedPost(id, authorId) {
            const [result] = await pool.execute(`
                DELETE FROM posts
                WHERE id = ? AND (
                    author_id = ? OR (author_id IS NULL AND author = (SELECT username FROM users WHERE id = ?))
                )
            `, [id, authorId, authorId]);
            return result.affectedRows > 0;
        },
        async importData(users, posts, { requireEmpty = false } = {}) {
            return transaction(pool, async connection => {
                if (requireEmpty) {
                    const [[{ occupied }]] = await connection.query(
                        'SELECT EXISTS (SELECT 1 FROM users UNION ALL SELECT 1 FROM posts) AS occupied',
                    );
                    if (Number(occupied)) throw new Error('The destination database already contains blog data.');
                }
                for (const user of users) await insertUser(connection, user);
                for (const post of posts) await insertPost(connection, post);
            });
        },
    };
}

module.exports = { connectionOptions, createDatabase };
