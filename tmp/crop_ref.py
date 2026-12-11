from PIL import Image
im=Image.open('tmp/reconcile3916/page-1.png');im.crop((70,320,480,390)).resize((1230,210)).save('tmp/reconcile3916/reference.png')
