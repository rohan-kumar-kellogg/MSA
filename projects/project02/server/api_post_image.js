//
// API function: post /image/:userid
//
// Uploads an image to S3 and inserts a record into the database.
//

const mysql2 = require('mysql2/promise');
const { get_dbConn, get_bucket, get_bucket_name, get_rekognition } = require('./helper.js');
const { PutObjectCommand } = require('@aws-sdk/client-s3');
const { DetectLabelsCommand } = require('@aws-sdk/client-rekognition');
const uuid = require('uuid');
const pRetry = (...args) => import('p-retry').then(({default: pRetry}) => pRetry(...args));

/**
 * post_image:
 *
 * @description uploads an image with a unique name to S3, allowing the
 * same local file to be uploaded multiple times if desired. A record
 * of this image is inserted into the database, and upon success a JSON
 * object of the form {message: ..., assetid: ...} is sent where message is
 * "success" and assetid is the unique id for this image in the database.
 * The image is also analyzed by the Rekognition AI service to label
 * objects within the image; the results of this analysis are also saved
 * in the database (and can be retrieved later via GET /image_labels).
 * If an error occurs, a status code of 500 is sent where the JSON object's
 * message is the error message and assetid is -1. An invalid userid is
 * considered a client-side error, resulting in a status code 400 with
 * a message "no such userid" and an assetid of -1.
 *
 * @param userid (required URL parameter) for whom we are uploading this image
 * @param request body {local_filename: string, data: base64-encoded string}
 * @returns JSON {message: string, assetid: int}
 */
exports.post_image = async (request, response) => {

  let dbConn;

  try {
    console.log("**Call to post /image/:userid...");

    let userid = parseInt(request.params.userid);

    // 1. Validate userid and get username
    async function try_get_username() {
      let dbConn;
      try {
        dbConn = await get_dbConn();
        let sql = `SELECT username FROM users WHERE userid = ?;`;
        let [rows, _] = await dbConn.execute(sql, [userid]);
        if (rows.length === 0) {
          throw new Error("no such userid");
        }
        return rows[0].username;
      } catch (err) {
        console.log("ERROR in try_get_username:");
        console.log(err.message);
        throw err;
      } finally {
        try { await dbConn.end(); } catch(err) { /*ignore*/ }
      }
    }

    let username;
    try {
      username = await pRetry(() => try_get_username(), {retries: 2});
    } catch (err) {
      if (err.message === "no such userid") {
        response.status(400).json({ "message": "no such userid", "assetid": -1 });
        return;
      }
      throw err;
    }

    // 2. Extract image data from request body
    let local_filename = request.body.local_filename;
    let image_base64 = request.body.data;
    let image_bytes = Buffer.from(image_base64, 'base64');

    // 3. Generate unique bucketkey and upload to S3
    let unique_str = uuid.v4();
    let bucketkey = username + "/" + unique_str + "-" + local_filename;

    let bucket = get_bucket();
    let s3_params = {
      Bucket: get_bucket_name(),
      Key: bucketkey,
      Body: image_bytes,
    };
    let s3_command = new PutObjectCommand(s3_params);
    console.log("uploading to S3...");
    await bucket.send(s3_command);

    // 4. Insert record into database using transaction
    async function try_insert_asset() {
      let dbConn;
      try {
        dbConn = await get_dbConn();
        await dbConn.beginTransaction();

        let sql = `INSERT INTO assets (userid, localname, bucketkey) VALUES (?, ?, ?);`;
        await dbConn.execute(sql, [userid, local_filename, bucketkey]);

        let [rows2, _] = await dbConn.execute(`SELECT LAST_INSERT_ID() AS assetid;`);
        let assetid = rows2[0].assetid;

        await dbConn.commit();
        return assetid;
      } catch (err) {
        try { await dbConn.rollback(); } catch(e) { /*ignore*/ }
        console.log("ERROR in try_insert_asset:");
        console.log(err.message);
        throw err;
      } finally {
        try { await dbConn.end(); } catch(err) { /*ignore*/ }
      }
    }

    let assetid = await pRetry(() => try_insert_asset(), {retries: 2});
    console.log(`inserted asset, assetid = ${assetid}`);

    // 5. Call Rekognition and store labels
    async function try_insert_labels() {
      let dbConn;
      try {
        let rekognition = get_rekognition();
        let rek_params = {
          Image: {
            S3Object: {
              Bucket: get_bucket_name(),
              Name: bucketkey,
            },
          },
          MaxLabels: 100,
          MinConfidence: 80.0,
        };
        let rek_command = new DetectLabelsCommand(rek_params);
        console.log("calling Rekognition...");
        let rek_results = await rekognition.send(rek_command);
        let labels = rek_results.Labels;

        dbConn = await get_dbConn();
        await dbConn.beginTransaction();

        for (let label of labels) {
          let sql = `INSERT INTO labels (assetid, label, confidence) VALUES (?, ?, ?);`;
          await dbConn.execute(sql, [assetid, label.Name, Math.floor(label.Confidence)]);
        }

        await dbConn.commit();
        console.log(`inserted ${labels.length} labels`);
      } catch (err) {
        try { await dbConn.rollback(); } catch(e) { /*ignore*/ }
        console.log("ERROR in try_insert_labels:");
        console.log(err.message);
        throw err;
      } finally {
        try { await dbConn.end(); } catch(err) { /*ignore*/ }
      }
    }

    await pRetry(() => try_insert_labels(), {retries: 2});

    // 6. Success
    console.log("success, sending response...");
    response.json({ "message": "success", "assetid": assetid });

  } catch (err) {
    console.log("ERROR:");
    console.log(err.message);
    response.status(500).json({ "message": err.message, "assetid": -1 });
  }

};