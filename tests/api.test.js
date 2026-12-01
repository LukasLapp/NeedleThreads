const request = require('supertest');
const {db} = require('../db/init');
const app = require('../server/server');

describe('NeedleThreads Checkpoint 1 API & DB Integration Tests', () => {
    let userId, hubId, postId;

    beforeAll(() => {
        // Create dummy user and hub for foreign keys
        const userStmt = db.prepare('INSERT OR IGNORE INTO users (username, email, bio) VALUES (?, ?, ?)');
        userStmt.run('LukasMaker', 'lukas@needlethreads.io', 'Cosplay enthusiast');

        const user = db.prepare('SELECT id FROM users WHERE email = ?').get('lukas@needlethreads.io');
        userId = user.id;

        const hub = db.prepare('SELECT id FROM hubs LIMIT 1').get();
        hubId = hub ? hub.id : 1;
    });

    it('GET /api/health should respond with status ok', async () => {
        const res = await request(app).get('/api/health');
        expect(res.statusCode).toBe(200);
        expect(res.body).toHaveProperty('status', 'ok');
    });

    it('POST /api/posts should insert post and link normalized materials/tags', async () => {
        const postPayload = {
            title: 'EVA Foam Helmet Build',
            author_id: userId,
            hub_id: hubId,
            content: 'Cut 10mm high density foam templates and heat-shaped with heat gun.',
            completion_pct: 45,
            materials: ['EVA Foam', 'Barge Cement'],
            tags: ['Armor', 'Props']
        };

        const res = await request(app).post('/api/posts').send(postPayload);
        expect(res.statusCode).toBe(201);
        expect(res.body).toHaveProperty('id');
        postId = res.body.id;
    });

    it('GET /api/posts/:id should retrieve post with normalized materials and tags', async () => {
        const res = await request(app).get(`/api/posts/${postId}`);
        expect(res.statusCode).toBe(200);
        expect(res.body.title).toBe('EVA Foam Helmet Build');
        expect(res.body.materials).toContain('EVA Foam');
        expect(res.body.tags).toContain('Armor');
    });

    it('PUT /api/posts/:id should update post details and re-sync junction tables', async () => {
        const updatePayload = {
            title: 'EVA Foam Helmet Build - Completed',
            hub_id: hubId,
            content: 'Cut 10mm high density foam templates and heat-shaped with heat gun.',
            completion_pct: 100,
            materials: ['EVA Foam', 'Barge Cement', 'Acrylic Paint'],
            tags: ['Armor', 'Props', 'Finished']
        };

        const res = await request(app).put(`/api/posts/${postId}`).send(updatePayload);
        expect(res.statusCode).toBe(200);

        // Verify updated values via GET
        const getRes = await request(app).get(`/api/posts/${postId}`);
        expect(getRes.statusCode).toBe(200);
        expect(getRes.body.title).toBe('EVA Foam Helmet Build - Completed');
        expect(getRes.body.completion_pct).toBe(100);
        expect(getRes.body.materials).toContain('Acrylic Paint');
        expect(getRes.body.tags).toContain('Finished');
    });

    it('DELETE /api/posts/:id should remove the post', async () => {
        const res = await request(app).delete(`/api/posts/${postId}`);
        expect(res.statusCode).toBe(200);

        const checkRes = await request(app).get(`/api/posts/${postId}`);
        expect(checkRes.statusCode).toBe(404);
    });
});

describe('Checkpoint 4 Single-Item Conditional Retrieval Tests', () => {
    let testPostId;

    beforeAll(async () => {
        const res = await request(app).post('/api/posts').send({
            title: 'Conditional Retrieval Test Post',
            author_id: 1,
            hub_id: 1,
            content: 'Testing retrieval logic by ID',
            completion_pct: 75,
            materials: ['Foam Board'],
            tags: ['Test']
        });
        testPostId = res.body.id;
    });

    it('GET /api/posts/:id should return 200 and single post object for valid ID', async () => {
        const res = await request(app).get(`/api/posts/${testPostId}`);
        expect(res.statusCode).toBe(200);
        expect(res.body.id).toBe(testPostId);
        expect(res.body.title).toBe('Conditional Retrieval Test Post');
        expect(res.body.materials).toContain('Foam Board');
    });

    it('GET /api/posts/:id should return 404 for non-existent post ID', async () => {
        const res = await request(app).get('/api/posts/999999');
        expect(res.statusCode).toBe(404);
        expect(res.body).toHaveProperty('error', 'Post not found');
    });

    it('GET /api/posts/:id/comments should return comments list for given post', async () => {
        const res = await request(app).get(`/api/posts/${testPostId}/comments`);
        expect(res.statusCode).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
    });
});

describe('Checkpoint 5 Conditional Search & Anti-Dump Tests', () => {
    let postAId;
    let postBId;

    beforeAll(async () => {
        const resA = await request(app).post('/api/posts').send({
            title: 'EVA Foam Helmet Build',
            author_id: 1,
            hub_id: 1,
            content: 'Heat-formed foam plates',
            completion_pct: 90,
            materials: ['EVA Foam', 'Plasti Dip'],
            tags: ['Armor', 'Weathering']
        });
        postAId = resA.body.id;

        const resB = await request(app).post('/api/posts').send({
            title: 'Victorian Corset',
            author_id: 1,
            hub_id: 2,
            content: 'Steel boning channels',
            completion_pct: 100,
            materials: ['Cotton Coutil', 'Spiral Steel Boning'],
            tags: ['Tailoring', 'Historical']
        });
        postBId = resB.body.id;
    });

    it('GET /api/search without filters should return 400 and prevent full DB dump', async () => {
        const res = await request(app).get('/api/search');
        expect(res.statusCode).toBe(400);
        expect(res.body).toHaveProperty('error');
    });

    it('GET /api/search?material=... should return only matching posts', async () => {
        const res = await request(app).get('/api/search?material=EVA%20Foam');
        expect(res.statusCode).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
        expect(res.body.some(p => p.id === postAId)).toBe(true);
        expect(res.body.some(p => p.id === postBId)).toBe(false);
    });

    it('GET /api/search with combined material AND tag should enforce intersection', async () => {
        // Valid intersection
        const matchRes = await request(app).get('/api/search?material=EVA%20Foam&tag=Weathering');
        expect(matchRes.statusCode).toBe(200);
        expect(matchRes.body.some(p => p.id === postAId)).toBe(true);

        // Mismatched intersection (Post A's material + Post B's tag)
        const emptyRes = await request(app).get('/api/search?material=EVA%20Foam&tag=Historical');
        expect(emptyRes.statusCode).toBe(200);
        expect(emptyRes.body.length).toBe(0);
    });
});

describe('Checkpoint 6 User Profile, Auth & Settings Tests', () => {
    let createdUserId;
    const uniqueSuffix = Date.now();
    const testUsername = `CosplayQueen_${uniqueSuffix}`;
    const initialEmail = `queen_${uniqueSuffix}@needlethreads.io`;
    const updatedEmail = `updated_${uniqueSuffix}@needlethreads.io`;

    it('POST /api/login should register a new user when email is provided', async () => {
        const res = await request(app).post('/api/login').send({
            username: testUsername,
            email: initialEmail
        });
        expect(res.statusCode).toBe(200);
        expect(res.body.username).toBe(testUsername);
        createdUserId = res.body.id;
    });

    it('GET /api/users/:id should return profile metadata and user posts array', async () => {
        const res = await request(app).get(`/api/users/${createdUserId}`);
        expect(res.statusCode).toBe(200);
        expect(res.body.email).toBe(initialEmail);
        expect(Array.isArray(res.body.posts)).toBe(true);
    });

    it('PUT /api/users/:id should update user bio and email', async () => {
        const res = await request(app).put(`/api/users/${createdUserId}`).send({
            username: testUsername,
            email: updatedEmail,
            bio: 'Prop maker specializing in LEDs'
        });
        expect(res.statusCode).toBe(200);
        expect(res.body.email).toBe(updatedEmail);
        expect(res.body.bio).toBe('Prop maker specializing in LEDs');
    });
});

describe('Checkpoint 7 Upvotes', () => {
    it('POST /api/posts/:id/upvote should toggle vote once per user without inflating count', async () => {
        const createRes = await request(app).post('/api/posts').send({
            title: 'Single Vote Test Post',
            author_id: 1,
            hub_id: 1,
            content: 'Testing duplicate upvote guard',
            completion_pct: 50
        });
        const postId = createRes.body.id;

        // First click -> increments to 1
        const firstVote = await request(app).post(`/api/posts/${postId}/upvote`).send({ user_id: 1 });
        expect(firstVote.statusCode).toBe(200);
        expect(firstVote.body.upvotes).toBe(1);
        expect(firstVote.body.upvoted).toBe(true);

        // Second click by same user -> removes vote back to 0 (cannot stack to 2)
        const secondVote = await request(app).post(`/api/posts/${postId}/upvote`).send({ user_id: 1 });
        expect(secondVote.statusCode).toBe(200);
        expect(secondVote.body.upvotes).toBe(0);
        expect(secondVote.body.upvoted).toBe(false);
    });
});