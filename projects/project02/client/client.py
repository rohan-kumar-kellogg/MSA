#
# Simple client-side testing code for photoapp API functions.
#
# Initial code:
#   Prof. Joe Hummel
#   Northwestern University
#

import photoapp
import logging
import sys


###################################################################
#
# main
#

#
# eliminate traceback so we just get error message:
#
sys.tracebacklimit = 0

#
# capture logging output in file 'log.txt'
#
logging.basicConfig(
  filename='log.txt',
  level=logging.INFO,
  format='%(asctime)s - %(levelname)s - %(message)s',
  filemode='w'
)

#
# run and test:
#
print()
print("**starting**")
print()

print("initializing:")
success = photoapp.initialize('photoapp-client-config.ini')
print(success)

if not success:
  print("**ERROR: photoapp failed to initialize, check log for errors")
  sys.exit(0)

print()

#
# get_ping:
#
try:
  print("**get_ping:")
  (M,N) = photoapp.get_ping()
  print(f"M: {M}")
  print(f"N: {N}")

except Exception as err:
  print("CLIENT ERROR:")
  print(str(err))

print()

#
# get_users:
#
try:
  print("**get_users:")
  users = photoapp.get_users()

  for user in users:
    print(user)
    
except Exception as err:
  print("CLIENT ERROR:")
  print(str(err))

print()

#
# get_images:
#
try:
  print("**get_images:")
  images = photoapp.get_images()
  for img in images:
    print(img)
except Exception as err:
  print("CLIENT ERROR:")
  print(str(err))

print()

#
# post_image:
#
try:
  print("**post_image:")
  assetid = photoapp.post_image(80001, "01degu.jpg")
  print(f"assetid: {assetid}")
except Exception as err:
  print("CLIENT ERROR:")
  print(str(err))

print()

#
# get_image:
#
try:
  print("**get_image:")
  if assetid:
    local = photoapp.get_image(assetid, "downloaded_test.jpg")
    print(f"downloaded to: {local}")
except Exception as err:
  print("CLIENT ERROR:")
  print(str(err))

print()

#
# get_image_labels:
#
try:
  print("**get_image_labels:")
  if assetid:
    labels = photoapp.get_image_labels(assetid)
    for lbl in labels:
      print(lbl)
except Exception as err:
  print("CLIENT ERROR:")
  print(str(err))

print()

#
# get_images_with_label:
#
try:
  print("**get_images_with_label:")
  results = photoapp.get_images_with_label("boat")
  for r in results:
    print(r)
except Exception as err:
  print("CLIENT ERROR:")
  print(str(err))

print()

#
# delete_images:
#
try:
  print("**delete_images:")
  result = photoapp.delete_images()
  print(f"result: {result}")
except Exception as err:
  print("CLIENT ERROR:")
  print(str(err))

print()

#
# verify delete worked:
#
try:
  print("**get_images (after delete):")
  images = photoapp.get_images()
  print(f"count: {len(images)}")
  for img in images:
    print(img)
except Exception as err:
  print("CLIENT ERROR:")
  print(str(err))

#
# done:
#
print()
print("**done**")
print()