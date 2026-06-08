const { createClient } = require('@libsql/client');

const client = createClient({
  url: 'libsql://v-flow-ai-vflowai.aws-ap-south-1.turso.io',
  authToken: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJpYXQiOjE3NzkxMzM4MjgsImlkIjoiMDE5ZTI3MDgtMjgwMS03MDRmLWIwZWMtYzc2MTA1OGM1ZGM2IiwicmlkIjoiOGZmNzgxZTctY2JkMy00ZDE2LTk1MGUtNDJiOTFlNDgyZmU2In0.Qnf0wvjeL2wgvl5Cb48tivXDzRd7UO6B8YXi2HGRgGh_AC5u_VVPNpUEEpEli6jgXqVzh9M1A-fRV1c6PYUTDA'
});

(async () => {
  try {
    console.log('Adding version column...');
    const result = await client.execute("ALTER TABLE user_profiles ADD COLUMN version INTEGER NOT NULL DEFAULT 1");
    console.log('ALTER TABLE OK:', JSON.stringify(result));
  } catch (e) {
    console.log('ALTER TABLE error (may be safe to ignore if column exists):', e.message);
  }

  // Verify
  const cols = await client.execute("PRAGMA table_info(user_profiles)");
  console.log('Current columns:', cols.rows.map(r => r.name).join(', '));
  process.exit(0);
})();
