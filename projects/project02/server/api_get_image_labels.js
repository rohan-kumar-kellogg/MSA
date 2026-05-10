const mysql2 = require('mysql2/promise');
const { get_dbConn } = require('./helper.js');
const pRetry = (...args) => import('p-retry').then(({default: pRetry}) => pRetry(...args));

exports.get_image_labels = async (request, response) => {

  async function try_get_image_labels(assetid) {
    let dbConn;
    try {
      dbConn = await get_dbConn();

      // validate assetid
      let sql = `SELECT assetid FROM assets WHERE assetid = ?;`;
      let [check, _] = await dbConn.execute(sql, [assetid]);
      if (check.length === 0) {
        throw new Error("no such assetid");
      }

      // get labels
      sql = `SELECT label, confidence FROM labels WHERE assetid = ? ORDER BY label ASC;`;
      let [rows, __] = await dbConn.execute(sql, [assetid]);
      return rows;
    } catch (err) {
      console.log("ERROR in try_get_image_labels:");
      console.log(err.message);
      throw err;
    } finally {
      try { await dbConn.end(); } catch(err) { /*ignore*/ }
    }
  }

  try {
    console.log("**Call to get /image_labels/:assetid...");

    let assetid = parseInt(request.params.assetid);

    let rows;
    try {
      rows = await pRetry(() => try_get_image_labels(assetid), {retries: 2});
    } catch (err) {
      if (err.message === "no such assetid") {
        response.status(400).json({ "message": "no such assetid", "data": [] });
        return;
      }
      throw err;
    }

    console.log("success, sending response...");
    response.json({ "message": "success", "data": rows });

  } catch (err) {
    console.log("ERROR:");
    console.log(err.message);
    response.status(500).json({ "message": err.message, "data": [] });
  }
};