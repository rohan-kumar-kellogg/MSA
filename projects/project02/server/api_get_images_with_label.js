const mysql2 = require('mysql2/promise');
const { get_dbConn } = require('./helper.js');
const pRetry = (...args) => import('p-retry').then(({default: pRetry}) => pRetry(...args));

exports.get_images_with_label = async (request, response) => {

  async function try_get_images_with_label(label) {
    let dbConn;
    try {
      dbConn = await get_dbConn();
      let sql = `
        SELECT assetid, label, confidence FROM labels
        WHERE label LIKE ?
        ORDER BY assetid ASC, label ASC;
      `;
      let search_pattern = "%" + label + "%";
      let [rows, _] = await dbConn.execute(sql, [search_pattern]);
      return rows;
    } catch (err) {
      console.log("ERROR in try_get_images_with_label:");
      console.log(err.message);
      throw err;
    } finally {
      try { await dbConn.end(); } catch(err) { /*ignore*/ }
    }
  }

  try {
    console.log("**Call to get /images_with_label/:label...");

    let label = request.params.label;

    let rows = await pRetry(() => try_get_images_with_label(label), {retries: 2});

    console.log("success, sending response...");
    response.json({ "message": "success", "data": rows });

  } catch (err) {
    console.log("ERROR:");
    console.log(err.message);
    response.status(500).json({ "message": err.message, "data": [] });
  }
};