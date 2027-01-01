# Build qnx/icon-disk.json for the QNX command line (QNX.md) from the output
# of dumpfs: make-icon-disk-json.py OUT OUT.list icon-disk.json [IMAGE]
# With the disk image, each directory's first block (its bytes after the
# block's 16-byte header) is kept too, as ied reads it.
import json,base64,sys
root, lst, target = sys.argv[1], sys.argv[2], sys.argv[3]
image = open(sys.argv[4],'rb') if len(sys.argv) > 4 else None
PART = 58    # the QNX partition's first block on ICON4_ST251_network_full.bin
nodes=[];text={};head={}
def is_text(d):
    if not d: return True
    bad=sum(1 for c in d if (c<32 and c not in (0x1e,9,0x0c,0x19,0x0a,0x0d)) or c==0x7f)
    return bad==0 and (d.count(0x1e)>0 or len(d)<200)
for line in open(lst,encoding='latin-1'):
    p,t,size,blocks,first,grp,mem,attr,gp,op,d0,d1,date=line.rstrip('\n').split('\t')
    nodes.append([p,t,int(size),int(blocks),int(first),int(grp),int(mem),int(attr),int(gp),int(op),date])
    if t=='f':
        d=open(root+p,'rb').read()
        if is_text(d) and len(d)<=65536: text[p]=d.decode('latin-1')
        else: head[p]=base64.b64encode(d[:1024]).decode()
    elif image:
        image.seek((int(first)+PART)*512+16)
        head[p]=base64.b64encode(image.read(496)).decode()
if image:
    # The root has no line of its own in the list; its first block is 19.
    image.seek((19+PART)*512+16)
    head['/']=base64.b64encode(image.read(496)).decode()
out={'format':1,'source':'ICON4_ST251_network_full.bin (archive.org icon-icon2-hard-disks), QNX partition, release 4.10.05',
     'free':53990,'total':65536,   # from dumpfs: "total 65536 free 53990"
     'nodes':nodes,'text':text,'head':head}
s=json.dumps(out,separators=(',',':'))
open(target,'w').write(s)
print(len(nodes),len(text),len(head),len(s))
