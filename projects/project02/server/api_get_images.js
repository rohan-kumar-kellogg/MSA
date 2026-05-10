//
// API function: get /images
//
// Returns all the images in the database, optionally filtered by userid.
//

const mysql2 = require('mysql2/promise');
const { get_dbConn } = require('./helper.js');
const pRetry = (...args) => import('p-retry').then(({default: pRetry}) => pRetry(...args));

/**
 * get_images:
 *
 * @description returns all the images in the database as a JSON object
 * {message: ..., data: ...} where message is either "success" or an
 * error message (with status code 500). If successful, the data is a list of
 * dictionary-like objects of the form {"assetid": int, "userid": int,
 * "localname": string, "bucketkey": string}, in order by assetid. If an error
 * occurs then the list is empty []. If a userid is given, then just the images
 * with that userid are returned; validity of the userid is not checked,
 * which implies that an empty list is returned if the userid is invalid.
 *
 * @param userid (optional query parameter) filters the returned images for just this userid
 * @returns JSON {message: string, data: [object, object, ...]}
 */
exports.get_images = async (request, response) => {

  async function try_get_images(userid)
  {
    let dbConn;
    try {
      dbConn = await get_dbConn();

      let sql;
      let params;

      if (userid) {
        sql = `
          SELECT assetid, userid, localname, bucketkey
          FROM assets
          WHERE userid = ?
          ORDER BY assetid ASC;
        `;
        params = [userid];
      } else {
        sql = `
          SELECT assetid, userid, localname, bucketkey
          FROM assets
          ORDER BY assetid ASC;
        `;
        params = [];
      }

      console.log("executing SQL...");

      let [rows, _] = await dbConn.execute(sql, params);

      console.log(`done, retrieved ${rows.length} rows`);

      return rows;
    }
    catch (err) {
      console.log("ERROR in try_get_images:");
      console.log(err.message);
      throw err;
    }
    finally {
      try { await dbConn.end(); } catch(err) { /*ignore*/ }
    }
  }

  try {
    console.log("**Call to get /images...");

    let userid = request.query.userid;

    let rows = await pRetry( () => try_get_images(userid), {retries: 2} );

    console.log("success, sending response...");

    response.json({
      "message": "success",
      "data": rows,
    });
  }
  catch (err) {
    console.log("ERROR:");
    console.log(err.message);

    response.status(500).json({
      "message": err.message,
      "data": [],
    });
  }

};