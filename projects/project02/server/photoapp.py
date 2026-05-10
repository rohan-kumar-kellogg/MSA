#
# PhotoApp API functions that interact with PhotoApp web service
# to support downloading and uploading images to S3, along with
# retrieving and updating data in associated photoapp database.
#
# Initial code (initialize, get_ping, get_users):
#   Prof. Joe Hummel
#   Northwestern University
#

import logging
import requests
from requests.exceptions import HTTPError, ConnectionError, Timeout
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type
from configparser import ConfigParser


#
# module-level varibles:
#
WEB_SERVICE_URL = 'set via call to initialize()'


###################################################################
#
# initialize
#
# Initializes local environment need to access PhotoApp web 
# service, based on given client-side configuration file. Call
# this function only once, and call before calling any other 
# API functions.
#
# NOTE: does not check to make sure we can actually reach the
# web service. Call get_ping() to check.
#
def initialize(client_config_file):
  """
  Initializes local environment for AWS access, returning True
  if successful and raising an exception if not. Call this 
  function only once, and call before calling any other API
  functions.
  
  Parameters
  ----------
  client_config_file is the name of the client-side configuration 
  file, probably 'photoapp-client-config.ini', which contains URL 
  for web service.
  
  Returns
  -------
  True if successful, raises an exception if not
  """

  try:
    #
    # extract and save URL of web service for other API functions:
    #
    global WEB_SERVICE_URL

    configur = ConfigParser()
    configur.read(client_config_file)
    WEB_SERVICE_URL = configur.get('client', 'webservice')

    #
    # success:
    #
    return True

  except Exception as err:
    logging.error("initialize():")
    logging.error(str(err))
    raise


###################################################################
#
# get_ping
#
# To "ping" a system is to see if it's up and running. This 
# function pings the bucket and the database server to make
# sure they are up and running. Returns a tuple (M, N), where
#
#   M = # of items in the photoapp bucket
#   N = # of users in the photoapp.users table
#
# If an error occurs / a service is not accessible, an exception
# is raised. Exceptions of type HTTPError are from the underlying
# web service.
#
@retry(stop=stop_after_attempt(3), 
        wait=wait_exponential(multiplier=1, min=2, max=30),
        retry=retry_if_exception_type((ConnectionError, Timeout)),
        reraise=True
      )
def get_ping():
  """
  Based on the configuration file, retrieves the # of items in the S3 bucket and
  the # of users in the photoapp.users table. Both values are returned as a tuple
  (M, N). If an error occurs, e.g. S3 or the database is unreachable, then an 
  exception is raised.
  
  Parameters
  ----------
  N/A
  
  Returns
  -------
  the tuple (M, N) where M is the # of items in the S3 bucket and
  N is the # of users in the photoapp.users table. If an error 
  occurs, e.g. S3 or the database is unreachable, then an exception
  is raised.
  """

  try:
    baseurl = WEB_SERVICE_URL

    url = baseurl + "/ping"

    response = requests.get(url)

    if response.status_code == 200:
      #
      # success
      #
      body = response.json()
      M = body['M']
      N = body['N']
      return (M, N)
    elif response.status_code == 500:
      #
      # failed:
      #
      body = response.json()
      msg = body['message']
      err_msg = f"status code {response.status_code}: {msg}"
      #
      # NOTE: this exception will not trigger retry mechanism, 
      # since we reached the server and the server-side failed, 
      # and we are assuming the server-side is also doing retries.
      #
      raise HTTPError(err_msg)
    else:
      # 
      # something unexpected happened, and in this case we don't 
      # have a JSON-based response, so let Python raise proper
      # HTTPError for us:
      #
      response.raise_for_status()

  except Exception as err:
    logging.error("get_ping():")
    logging.error(str(err))
    #
    # raise exception to trigger retry mechanism if appropriate:
    #
    raise

  finally:
    # nothing to do
    pass


###################################################################
#
# get_users
#
@retry(stop=stop_after_attempt(3), 
        wait=wait_exponential(multiplier=1, min=2, max=30),
        retry=retry_if_exception_type((ConnectionError, Timeout)),
        reraise=True
      )
def get_users():
  """
  Returns a list of all the users in the database. Each element 
  of the list is a tuple containing userid, username, givenname
  and familyname (in this order). The tuples are ordered by 
  userid, ascending. If an error occurs, an exception is raised.
  Exceptions of type HTTPError are from the underlying web service.
  
  Parameters
  ----------
  N/A
  
  Returns
  -------
  a list of all the users, where each element of the list is a tuple
  containing userid, username, givenname, and familyname in that 
  order. The list is ordered by userid, ascending. On error an 
  exception is raised; exceptions of type HTTPError are from the 
  underlying web service.
  """

  try:
    baseurl = WEB_SERVICE_URL

    url = baseurl + "/users"

    response = requests.get(url)

    if response.status_code == 200:
      #
      # success
      #
      body = response.json()
      rows = body['data']

      # 
      # rows is a dictionary-like list of objects, so
      # let's extract the values and discard the keys
      # to honor the API's return value:
      #
      users = []

      for row in rows:
        userid = row["userid"]
        username = row["username"]
        givenname = row["givenname"]
        familyname = row["familyname"]
        #
        user = (userid, username, givenname, familyname)
        users.append(user)

      return users
    elif response.status_code == 500:
      #
      # failed:
      #
      body = response.json()
      msg = body['message']
      err_msg = f"status code {response.status_code}: {msg}"
      #
      # NOTE: this exception will not trigger retry mechanism, 
      # since we reached the server and the server-side failed, 
      # and we are assuming the server-side is also doing retries.
      #
      raise HTTPError(err_msg)
    else:
      # 
      # something unexpected happened, and in this case we don't 
      # have a JSON-based response, so let Python raise proper
      # HTTPError for us:
      #
      response.raise_for_status()

  except Exception as err:
    logging.error("get_users():")
    logging.error(str(err))
    #
    # raise exception to trigger retry mechanism if appropriate:
    #
    raise

  finally:
    # nothing to do
    pass


###################################################################
#
# get_images
#
@retry(stop=stop_after_attempt(3),
       wait=wait_exponential(multiplier=1, min=2, max=30),
       retry=retry_if_exception_type((ConnectionError, Timeout)),
       reraise=True)
def get_images(userid=None):
  try:
    baseurl = WEB_SERVICE_URL
    if userid is None:
      url = baseurl + "/images"
    else:
      url = baseurl + "/images?userid=" + str(userid)

    response = requests.get(url)

    if response.status_code == 200:
      body = response.json()
      rows = body['data']
      images = []
      for row in rows:
        images.append((row["assetid"], row["userid"], row["localname"], row["bucketkey"]))
      return images
    elif response.status_code in [400, 500]:
      body = response.json()
      raise HTTPError(f"status code {response.status_code}: {body['message']}")
    else:
      response.raise_for_status()

  except Exception as err:
    logging.error("get_images():")
    logging.error(str(err))
    raise

###################################################################
#
# post_image
#
@retry(stop=stop_after_attempt(3),
       wait=wait_exponential(multiplier=1, min=2, max=30),
       retry=retry_if_exception_type((ConnectionError, Timeout)),
       reraise=True)
def post_image(userid, local_filename):
  try:
    import base64, os

    if not os.path.isfile(local_filename):
      raise ValueError(f"no such file: {local_filename}")

    baseurl = WEB_SERVICE_URL
    url = baseurl + "/image/" + str(userid)

    infile = open(local_filename, "rb")
    image_bytes = infile.read()
    infile.close()

    encoded_bytes = base64.b64encode(image_bytes)
    image_str = encoded_bytes.decode()

    data = {"local_filename": local_filename, "data": image_str}
    response = requests.post(url, json=data)

    if response.status_code == 200:
      body = response.json()
      return body['assetid']
    elif response.status_code == 400:
      body = response.json()
      raise ValueError(body['message'])
    elif response.status_code == 500:
      body = response.json()
      raise HTTPError(f"status code {response.status_code}: {body['message']}")
    else:
      response.raise_for_status()

  except Exception as err:
    logging.error("post_image():")
    logging.error(str(err))
    raise


###################################################################
#
# get_image
#
@retry(stop=stop_after_attempt(3),
       wait=wait_exponential(multiplier=1, min=2, max=30),
       retry=retry_if_exception_type((ConnectionError, Timeout)),
       reraise=True)
def get_image(assetid, local_filename=None):
  try:
    import base64

    baseurl = WEB_SERVICE_URL
    url = baseurl + "/image/" + str(assetid)

    response = requests.get(url)

    if response.status_code == 200:
      body = response.json()
      if local_filename is None:
        local_filename = body['local_filename']
      image_base64 = body['data']
      image_bytes = base64.b64decode(image_base64)
      outfile = open(local_filename, "wb")
      outfile.write(image_bytes)
      outfile.close()
      return local_filename
    elif response.status_code == 400:
      body = response.json()
      raise ValueError(body['message'])
    elif response.status_code == 500:
      body = response.json()
      raise HTTPError(f"status code {response.status_code}: {body['message']}")
    else:
      response.raise_for_status()

  except Exception as err:
    logging.error("get_image():")
    logging.error(str(err))
    raise

###################################################################
#
# get_image_labels
#
@retry(stop=stop_after_attempt(3),
       wait=wait_exponential(multiplier=1, min=2, max=30),
       retry=retry_if_exception_type((ConnectionError, Timeout)),
       reraise=True)
def get_image_labels(assetid):
  try:
    baseurl = WEB_SERVICE_URL
    url = baseurl + "/image_labels/" + str(assetid)

    response = requests.get(url)

    if response.status_code == 200:
      body = response.json()
      rows = body['data']
      labels = []
      for row in rows:
        labels.append((row["label"], row["confidence"]))
      return labels
    elif response.status_code == 400:
      body = response.json()
      raise ValueError(body['message'])
    elif response.status_code == 500:
      body = response.json()
      raise HTTPError(f"status code {response.status_code}: {body['message']}")
    else:
      response.raise_for_status()

  except Exception as err:
    logging.error("get_image_labels():")
    logging.error(str(err))
    raise
    

###################################################################
#
# get_images_with_label
#
@retry(stop=stop_after_attempt(3),
       wait=wait_exponential(multiplier=1, min=2, max=30),
       retry=retry_if_exception_type((ConnectionError, Timeout)),
       reraise=True)
def get_images_with_label(label):
  try:
    baseurl = WEB_SERVICE_URL
    url = baseurl + "/images_with_label/" + str(label)

    response = requests.get(url)

    if response.status_code == 200:
      body = response.json()
      rows = body['data']
      results = []
      for row in rows:
        results.append((row["assetid"], row["label"], row["confidence"]))
      return results
    elif response.status_code == 500:
      body = response.json()
      raise HTTPError(f"status code {response.status_code}: {body['message']}")
    else:
      response.raise_for_status()

  except Exception as err:
    logging.error("get_images_with_label():")
    logging.error(str(err))
    raise


###################################################################
#
# delete_images
#
@retry(stop=stop_after_attempt(3),
       wait=wait_exponential(multiplier=1, min=2, max=30),
       retry=retry_if_exception_type((ConnectionError, Timeout)),
       reraise=True)
def delete_images():
  try:
    baseurl = WEB_SERVICE_URL
    url = baseurl + "/images"

    response = requests.delete(url)

    if response.status_code == 200:
      return True
    elif response.status_code == 500:
      body = response.json()
      raise HTTPError(f"status code {response.status_code}: {body['message']}")
    else:
      response.raise_for_status()

  except Exception as err:
    logging.error("delete_images():")
    logging.error(str(err))
    raise
