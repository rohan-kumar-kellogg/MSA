const mysql2 = require('mysql2/promise');
const { get_dbConn, get_bucket, get_bucket_name } = require('./helper.js');
const { DeleteObjectsCommand } = require('@aws-sdk/client-s3');
const pRetry = (...args) => import('p-retry').then(({default: pRetry}) => pRetry(...args));

exports.delete_images = async (request, response) => {

  async function try_clear_db() {
    let dbConn;
    try {
      dbConn = await get_dbConn();
      await dbConn.beginTransaction();

      // get all bucketkeys first
      let [rows, _] = await dbConn.execute(`SELECT bucketkey FROM assets;`);

      // clear tables using query() not execute() for multi-statement
      let sql = `
        SET foreign_key_checks = 0;
        TRUNCATE TABLE labels;
        TRUNCATE TABLE assets;
        SET foreign_key_checks = 1;
        ALTER TABLE assets AUTO_INCREMENT = 1001;
      `;
      await dbConn.query(sql);

      await dbConn.commit();
      return rows;
    } catch (err) {
      try { await dbConn.rollback(); } catch(e) { /*ignore*/ }
      console.log("ERROR in try_clear_db:");
      console.log(err.message);
      throw err;
    } finally {
      try { await dbConn.end(); } catch(err) { /*ignore*/ }
    }
  }

  try {
    console.log("**Call to delete /images...");

    let rows = await pRetry(() => try_clear_db(), {retries: 2});

    // delete from S3 if there are any images
    if (rows.length > 0) {
      let objects_to_delete = rows.map(row => ({ Key: row.bucketkey }));
      let bucket = get_bucket();
      let parameters = {
        Bucket: get_bucket_name(),
        Delete: { Objects: objects_to_delete },
      };
      let command = new DeleteObjectsCommand(parameters);
      console.log("deleting from S3...");
      await bucket.send(command);
    }

    console.log("success, sending response...");
    response.json({ "message": "success" });

  } catch (err) {
    console.log("ERROR:");
    console.log(err.message);
    response.status(500).json({ "message": err.message });
  }
};