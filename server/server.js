const express = require('express');
const path = require('path');
const {db, initDb} = require('../db/init');

const app = express();
const PORT = process.env.PORT || 3000;

initDb();

app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// --Health Check--
app.get('/api/health', (req, res) => {
    res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

// --Hub API Endpoints--
app.get('/api/hubs', (req, res) => {
    try {
        const hubs = db.prepare('SELECT * FROM hubs ORDER BY name ASC').all();
        res.json(hubs);
    } catch (err) {
        res.status(500).json({error: err.message});
    }
});

// --API Endpoints--

// Helper Function for material and tag insertions
function syncMaterialsAndTags(postId, materials = [], tags = []) {
    // Sync Materials
    db.prepare('DELETE FROM post_materials WHERE post_id = ?').run(postId);
    const insertMat = db.prepare('INSERT OR IGNORE INTO materials (name) VALUES (?)');
    const getMat = db.prepare('SELECT id FROM materials WHERE name = ?');
    const linkMat = db.prepare('INSERT INTO post_materials (post_id, material_id) VALUES (?, ?)');

    for (const matName of materials) {
        const cleanName = matName.trim();
        if (cleanName) {
            insertMat.run(cleanName);
            const mat = getMat.get(cleanName);
            linkMat.run(postId, mat.id);
        }
    }

    // Sync Tags
    db.prepare('DELETE FROM post_tags WHERE post_id = ?').run(postId);
    const insertTag = db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)');
    const getTag = db.prepare('SELECT id FROM tags WHERE name = ?');
    const linkTag = db.prepare('INSERT INTO post_tags (post_id, tag_id) VALUES (?, ?)');

    for (const tagName of tags) {
        const cleanTag = tagName.trim();
        if (cleanTag) {
            insertTag.run(cleanTag);
            const tag = getTag.get(cleanTag);
            linkTag.run(postId, tag.id);
        }
    }
}

//------GET ROUTES------

// GET /api/posts/:id - Single item
app.get('/api/posts/:id', (req, res) => {
    try {
        const post = db.prepare('SELECT post.*, u.username as author_name, hub.name as hub_name \n' +
            '      FROM posts post\n' +
            '      JOIN users u ON post.author_id = u.id\n' +
            '      JOIN hubs hub ON post.hub_id = hub.id\n' +
            '      WHERE post.id = ?').get(req.params.id);
        if (!post) return res.status(404).json({error: 'Post not found'});

        //Fetch materials and tags
        const materials = db.prepare('SELECT m.name FROM materials m\n' +
            '      JOIN post_materials pm ON m.id = pm.material_id\n' +
            '      WHERE pm.post_id = ?').all(req.params.id).map(m=> m.name);

        const tags = db.prepare('SELECT t.name FROM tags t\n' +
            '      JOIN post_tags pt ON t.id = pt.tag_id\n' +
            '      WHERE pt.post_id = ?').all(req.params.id).map(t => t.name);

        const userId = parseInt(req.query.user_id, 10) || 1;
        const hasUpvoted = !!db.prepare(
            'SELECT 1 FROM post_upvotes WHERE user_id = ? AND post_id = ?'
        ).get(userId, req.params.id);

        res.json({ ...post, materials, tags, user_has_upvoted: hasUpvoted });
    } catch (err) {
        res.status(500).json({error: err.message});
    }
});

// GET /api/posts - All posts or filtered by hub_id
app.get('/api/posts', (req, res) => {
    try {
        const { hub_id } = req.query;
        let query = `
            SELECT post.*, u.username as author_name, hub.name as hub_name 
            FROM posts post
            JOIN users u ON post.author_id = u.id
            JOIN hubs hub ON post.hub_id = hub.id
        `;
        const params = [];

        if (hub_id) {
            query += ` WHERE post.hub_id = ?`;
            params.push(hub_id);
        }

        query += ` ORDER BY post.created_at DESC`;

        const posts = db.prepare(query).all(...params);
        res.json(posts);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/posts/:id/comments - Retrieve post comments
app.get('/api/posts/:id/comments', (req, res) => {
    try {
        const comments = db.prepare(`
            SELECT comment.*, u.username as author_name 
            FROM comments comment
            JOIN users u ON comment.author_id = u.id
            WHERE comment.post_id = ?
            ORDER BY comment.created_at ASC
        `).all(req.params.id);

        res.json(comments);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/materials - Populate dropdown options
app.get('/api/materials', (req, res) => {
    try {
        const materials = db.prepare('SELECT * FROM materials ORDER BY name ASC').all();
        res.json(materials);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/tags - Populate dropdown options
app.get('/api/tags', (req, res) => {
    try {
        const tags = db.prepare('SELECT * FROM tags ORDER BY name ASC').all();
        res.json(tags);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/search - Conditional relational search
app.get('/api/search', (req, res) => {
    try {
        const { material, tag, hub_id } = req.query;

        const cleanMat = material ? material.trim() : '';
        const cleanTag = tag ? tag.trim() : '';
        const numericHubId = hub_id && hub_id !== 'all' ? parseInt(hub_id, 10) : null;

        // Guard against full database dumps when no valid search criteria are supplied
        if (!cleanMat && !cleanTag && (!numericHubId || isNaN(numericHubId))) {
            return res.status(400).json({
                error: 'At least one search filter (material, tag, or hub_id) is required.'
            });
        }

        let query = `
            SELECT DISTINCT post.*, u.username as author_name, hub.name as hub_name
            FROM posts post
            JOIN users u ON post.author_id = u.id
            JOIN hubs hub ON post.hub_id = hub.id
        `;
        const conditions = [];
        const params = [];

        if (cleanMat) {
            query += `
                JOIN post_materials pm ON post.id = pm.post_id
                JOIN materials m ON pm.material_id = m.id
            `;
            conditions.push(`LOWER(m.name) = LOWER(?)`);
            params.push(cleanMat);
        }

        if (cleanTag) {
            query += `
                JOIN post_tags pt ON post.id = pt.post_id
                JOIN tags t ON pt.tag_id = t.id
            `;
            conditions.push(`LOWER(t.name) = LOWER(?)`);
            params.push(cleanTag);
        }

        if (numericHubId && !isNaN(numericHubId)) {
            conditions.push(`post.hub_id = ?`);
            params.push(numericHubId);
        }

        query += ` WHERE ` + conditions.join(' AND ');
        query += ` ORDER BY post.created_at DESC`;

        const results = db.prepare(query).all(...params);
        res.json(results);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/users/:id - Fetch user profile & their build logs
app.get('/api/users/:id', (req, res) => {
    try {
        const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
        if (!user) return res.status(404).json({ error: 'User not found' });

        const posts = db.prepare(`
            SELECT post.*, hub.name as hub_name 
            FROM posts post
            JOIN hubs hub ON post.hub_id = hub.id
            WHERE post.author_id = ?
            ORDER BY post.created_at DESC
        `).all(req.params.id);

        res.json({ ...user, posts });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

//------POST ROUTES------

// POST /api/posts
app.post('/api/posts', (req, res) => {
    const { title, author_id, hub_id, content, completion_pct, materials, tags } = req.body;

    if (!title || !title.trim() || !author_id || !hub_id || !content || !content.trim()) {
        return res.status(400).json({ error: 'Missing required fields: title, author_id, hub_id, content' });
    }

    const pct = parseInt(completion_pct, 10) || 0;
    if (pct < 0 || pct > 100) {
        return res.status(400).json({ error: 'Completion percentage must be between 0 and 100' });
    }

    const createPost = db.transaction(() => {
        const stmt = db.prepare('INSERT INTO posts (title, author_id, hub_id, content, completion_pct) \n' +
            'VALUES (?, ?, ?, ?, ?)');
        const info = stmt.run(title.trim(), author_id, hub_id, content.trim(), pct);
        const postId = info.lastInsertRowid;

        syncMaterialsAndTags(postId, materials, tags);
        return postId;
    });

    try {
        const postId = createPost();
        res.status(201).json({ id: postId, message: 'Build log successfully created' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/posts/:id/comments - Add new comment
app.post('/api/posts/:id/comments', (req, res) => {
    const postId = req.params.id;
    const { author_id, content, parent_id } = req.body;

    if (!content || !content.trim()) {
        return res.status(400).json({ error: 'Comment content is required' });
    }

    const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
    if (!post) return res.status(404).json({ error: 'Post not found' });

    // Validate if the requested user exists; fallback to the first user in the DB
    let validAuthorId = author_id;
    const userExists = validAuthorId
        ? db.prepare('SELECT id FROM users WHERE id = ?').get(validAuthorId)
        : null;

    if (!userExists) {
        const defaultUser = db.prepare('SELECT id FROM users ORDER BY id ASC LIMIT 1').get();
        if (!defaultUser) {
            return res.status(400).json({ error: 'No valid user found in database to attach comment.' });
        }
        validAuthorId = defaultUser.id;
    }

    try {
        const stmt = db.prepare(`
            INSERT INTO comments (post_id, author_id, content, parent_id)
            VALUES (?, ?, ?, ?)
        `);
        const info = stmt.run(postId, validAuthorId, content.trim(), parent_id || null);
        const commentId = Number(info.lastInsertRowid);

        const newComment = db.prepare(`
            SELECT c.*, u.username as author_name
            FROM comments c
                     JOIN users u ON c.author_id = u.id
            WHERE c.id = ?
        `).get(commentId);

        res.status(201).json(newComment);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/login - Authenticate or register a crafter profile
app.post('/api/login', (req, res) => {
    const { username, email } = req.body;
    if (!username || !username.trim()) {
        return res.status(400).json({ error: 'Username is required' });
    }

    try {
        const cleanUser = username.trim();
        let user = db.prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)').get(cleanUser);

        // Register automatically if user doesn't exist yet and email is provided
        if (!user) {
            if (!email || !email.trim()) {
                return res.status(404).json({ error: 'User not found. Provide an email to register a new account.' });
            }
            const info = db.prepare('INSERT INTO users (username, email, bio) VALUES (?, ?, ?)')
                .run(cleanUser, email.trim(), 'New NeedleThreads crafter!');
            user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(info.lastInsertRowid));
        }

        res.status(200).json(user);
    } catch (err) {
        if (err.message.includes('UNIQUE constraint failed')) {
            return res.status(400).json({ error: 'Username or email is already in use.' });
        }
        res.status(500).json({ error: err.message });
    }
});

// POST /api/posts/:id/upvote - Increment build log upvote counter
app.post('/api/posts/:id/upvote', (req, res) => {
    const postId = parseInt(req.params.id, 10);
    const userId = parseInt(req.body.user_id, 10) || 1;

    try {
        const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
        if (!post) {
            return res.status(404).json({ error: 'Build log not found' });
        }

        const user = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        const toggleVote = db.transaction(() => {
            const existing = db.prepare(
                'SELECT 1 FROM post_upvotes WHERE user_id = ? AND post_id = ?'
            ).get(userId, postId);

            if (existing) {
                db.prepare('DELETE FROM post_upvotes WHERE user_id = ? AND post_id = ?')
                    .run(userId, postId);
                db.prepare('UPDATE posts SET upvotes = MAX(0, upvotes - 1) WHERE id = ?')
                    .run(postId);
                return false;
            } else {
                db.prepare('INSERT INTO post_upvotes (user_id, post_id) VALUES (?, ?)')
                    .run(userId, postId);
                db.prepare('UPDATE posts SET upvotes = upvotes + 1 WHERE id = ?')
                    .run(postId);
                return true;
            }
        });

        const upvoted = toggleVote();
        const updated = db.prepare('SELECT id, upvotes FROM posts WHERE id = ?').get(postId);

        res.status(200).json({ ...updated, upvoted });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

//------PUT ROUTES------

// PUT /api/posts/:id
app.put('/api/posts/:id', (req, res) => {
    const postId = req.params.id;
    const { title, hub_id, content, completion_pct, materials, tags } = req.body;

    const existingPost = db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
    if (!existingPost) {
        return res.status(404).json({ error: 'Post not found' });
    }

    if (!title || !title.trim() || !hub_id || !content || !content.trim()) {
        return res.status(400).json({ error: 'Missing required fields: title, hub_id, content' });
    }

    const pct = parseInt(completion_pct, 10) || 0;
    if (pct < 0 || pct > 100) {
        return res.status(400).json({ error: 'Completion percentage must be between 0 and 100' });
    }

    const updatePost = db.transaction(() => {
        db.prepare('UPDATE posts\n' +
            'SET title = ?, hub_id = ?, content = ?, completion_pct = ?, updated_at = CURRENT_TIMESTAMP\n' +
            'WHERE id = ?').run(title.trim(), hub_id, content.trim(), pct, postId);

        syncMaterialsAndTags(postId, materials, tags);
    });

    try {
        updatePost();
        res.status(200).json({ id: postId, message: 'Build log successfully updated' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/users/:id - Update account settings
app.put('/api/users/:id', (req, res) => {
    const { username, email, bio } = req.body;
    if (!username || !username.trim() || !email || !email.trim()) {
        return res.status(400).json({ error: 'Username and email are required.' });
    }

    try {
        const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
        if (!existing) return res.status(404).json({ error: 'User not found' });

        db.prepare('UPDATE users SET username = ?, email = ?, bio = ? WHERE id = ?')
            .run(username.trim(), email.trim(), (bio || '').trim(), req.params.id);

        const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
        res.status(200).json(updatedUser);
    } catch (err) {
        if (err.message.includes('UNIQUE constraint failed')) {
            return res.status(400).json({ error: 'Username or email already taken.' });
        }
        res.status(500).json({ error: err.message });
    }
});

//------DELETE ROUTES------

// DELETE /api/posts/:id
app.delete('/api/posts/:id', (req, res) => {
    try {
        const info = db.prepare('DELETE FROM posts WHERE id = ?').run(req.params.id);
        if (info.changes === 0) return res.status(404).json({ error: 'Post not found' });
        res.status(200).json({ message: 'Post successfully deleted' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --Fallback catch-all for SPA routes--
app.get('/{*splat}', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/index.html'));
});

if (require.main === module){
    app.listen(PORT, () => {
        console.log(`NeedleThreads running on port ${PORT}`);
    });
}

module.exports = app;