const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

//Get all projects for user
router.get('/', auth, async (req, res) => {
    try {
    const result = await db.query(
        `SELECT p.* FROM projects p 
        JOIN project_members pm ON pm.project_id = p.id
        WHERE pm.user_id = $1
        ORDER BY p.created_at DESC`,
        [req.user.id]
    );
    res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

//Create project
router.post('/', auth, async (req, res) => {
    const { name, description } = req.body;
    const client = await db.connect();
    try {
        await client.query('BEGIN');
        const proj = await client.query(
            'INSERT INTO projects (name, description, owner_id) VALUES ($1,$2,$3) RETURNING *',
            [name, description, req.user.id]
        );
        const projectId = proj.rows[0].id;
        await client.query(
            'INSERT INTO project_members (project_id, user_id, role) VALUES ($1,$2,$3)',
            [projectId, req.user.id, 'owner']
        );

        //Create default columns
        const defaultCols = ['To Do', 'In Progress', 'Done'];
        for (let i = 0; i < defaultCols.length; i++) {
            await client.query(
                'INSERT INTO columns (project_id,title, position) VALUES ($1,$2,$3)',
                [projectId, defaultCols[i], i]
            );
        }
        await client.query('COMMIT');
        res.json(proj.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ error:err.message });
    } finally {
        client.release();
    }
});

//Get single project with columns and tasks
router.get('/:id', auth, async (req, res) => {
    const { id } = req.params;
    const columns = await db.query(
        'SELECT * FROM columns WHERE project_id=$1 ORDER By position',
        [id]
    );
    const tasks = await db.query(
        `SELECT t.*, u.name as assignee_name
        FROM tasks t
        LEFT JOIN users u ON t.assignee_id = u.id
        WHERE t.column_id IN (SELECT id FROM columns WHERE project_id=$1)
        ORDER BY t.position`,
        [id]
    );
    res.json({ columns: columns.rows, tasks: tasks.rows });
});

module.exports = router;