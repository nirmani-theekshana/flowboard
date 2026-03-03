const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

// ✅ IMPORTANT: /reorder/batch must come BEFORE /:id routes
router.put('/reorder/batch', auth, async (req, res) => {
  const { tasks } = req.body;

  if (!tasks || !Array.isArray(tasks)) {
    return res.status(400).json({ error: 'Invalid tasks array' });
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    for (const task of tasks) {
      await client.query(
        'UPDATE tasks SET column_id=$1, position=$2 WHERE id=$3',
        [task.column_id, task.position, task.id]
      );
    }
    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Reorder error:', err.message);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// Create task
router.post('/', auth, async (req, res) => {
  const { column_id, title, description, priority, due_date, assignee_id } = req.body;

  if (!column_id || !title) {
    return res.status(400).json({ error: 'column_id and title are required' });
  }

  try {
    const pos = await db.query(
      'SELECT COUNT(*) FROM tasks WHERE column_id=$1',
      [column_id]
    );
    const result = await db.query(
      `INSERT INTO tasks (column_id, title, description, priority, due_date, assignee_id, position)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        column_id,
        title,
        description || null,
        priority || 'medium',
        due_date || null,
        assignee_id || null,
        parseInt(pos.rows[0].count)
      ]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Create task error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Update task
router.put('/:id', auth, async (req, res) => {
  const { title, description, priority, due_date, assignee_id, column_id, position } = req.body;
  const { id } = req.params;

  if (!title || !column_id) {
    return res.status(400).json({ error: 'title and column_id are required' });
  }

  try {
    const result = await db.query(
      `UPDATE tasks
       SET title=$1, description=$2, priority=$3, due_date=$4,
           assignee_id=$5, column_id=$6, position=$7
       WHERE id=$8
       RETURNING *`,
      [
        title,
        description || null,
        priority || 'medium',
        due_date || null,
        assignee_id || null,
        column_id,
        position ?? 0,
        id
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Task not found' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Update task error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Delete task
router.delete('/:id', auth, async (req, res) => {
  try {
    await db.query('DELETE FROM tasks WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    console.error('Delete task error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;