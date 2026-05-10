const mysql2 = require('mysql2/promise');
const { get_dbConn, get_bucket, get_bucket_name } = require('./helper.js');
const { GetObjectCommand } = require('@aws-sdk/client-s3');
const pRetry = (...args) => import('p-retry').then(({default: pRetry}) => pRetry(...args));

exports.get_image = async (request, response) => {

  async function try_get_asset(assetid) {
    let dbConn;
    try {
      dbConn = await get_dbConn();
      let sql = `SELECT userid, localname, bucketkey FROM assets WHERE assetid = ?;`;
      let [rows, _] = await dbConn.execute(sql, [assetid]);
      if (rows.length === 0) {
        throw new Error("no such assetid");
      }
      return rows[0];
    } catch (err) {
      console.log("ERROR in try_get_asset:");
      console.log(err.message);
      throw err;
    } finally {
      try { await dbConn.end(); } catch(err) { /*ignore*/ }
    }
  }

  try {
    console.log("**Call to get /image/:assetid...");

    let assetid = parseInt(request.params.assetid);

    let row;
    try {
      row = await pRetry(() => try_get_asset(assetid), {retries: 2});
    } catch (err) {
      if (err.message === "no such assetid") {
        response.status(400).json({ "message": "no such assetid", "userid": -1 });
        return;
      }
      throw err;
    }

    let bucket = get_bucket();
    let parameters = {
      Bucket: get_bucket_name(),
      Key: row.bucketkey,
    };
    let command = new GetObjectCommand(parameters);
    console.log("downloading from S3...");
    let results_s3 = await bucket.send(command);

    let image_str = await results_s3.Body.transformToString("base64");

    console.log("success, sending response...");
    response.json({
      "message": "success",
      "userid": row.userid,
      "local_filename": row.localname,
      "data": image_str,
    });

  } catch (err) {
    console.log("ERROR:");
    console.log(err.message);
    response.status(500).json({ "message": err.message, "userid": -1 });
  }
};