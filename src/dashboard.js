// One snapshot of the library. Only metadata is read, never image blobs.
async function getDashboard(pool, requestTtlMs, days) {
  const { rows: [report] } = await pool.query(`
    WITH bounds AS (
      SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today
    ), daily AS (
      SELECT (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, count(*) AS photos
      FROM image_drive.images, bounds
      WHERE created_at >= ((today - ($1::int - 1))::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
      GROUP BY 1
    ), usage_by_user AS (
      SELECT user_id, count(*) AS photos, sum(size_bytes) AS bytes
      FROM image_drive.images GROUP BY user_id
    )
    SELECT
      (SELECT count(*)::int FROM image_drive.folders) AS folders,
      (SELECT count(*)::int FROM image_drive.account_requests
        WHERE created_at > CURRENT_TIMESTAMP - $2 * INTERVAL '1 millisecond') AS pending,
      (SELECT json_agg(json_build_object(
        'username', u.username, 'photos', coalesce(s.photos,0), 'bytes', coalesce(s.bytes,0)
      ) ORDER BY s.bytes DESC NULLS LAST, u.username)
        FROM image_drive.users u LEFT JOIN usage_by_user s ON u.id = s.user_id) AS accounts,
      (SELECT json_agg(json_build_object(
        'date', to_char(today - offset_days, 'DD/MM'), 'photos', coalesce(d.photos,0)
      ) ORDER BY offset_days DESC)
        FROM bounds CROSS JOIN generate_series(0, $1::int - 1) AS offset_days
        LEFT JOIN daily d ON d.day = today - offset_days) AS history
  `, [days, requestTtlMs]);
  report.accounts ??= [];
  report.photos = report.accounts.reduce((sum, a) => sum + a.photos, 0);
  report.bytes = report.accounts.reduce((sum, a) => sum + a.bytes, 0);
  return report;
}

function formatStorage(bytes) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let i = 0;
  while (bytes >= 1024 && i < units.length - 1) {
    bytes /= 1024;
    i++;
  }
  return bytes.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' ' + units[i];
}

module.exports = { getDashboard, formatStorage };
