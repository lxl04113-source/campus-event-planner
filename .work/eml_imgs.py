import sys, email, pathlib
from email import policy
src=pathlib.Path(sys.argv[1]); out=pathlib.Path(sys.argv[2])
for i,f in enumerate(sorted(src.glob('*.eml')),1):
    m=email.message_from_bytes(f.read_bytes(),policy=policy.default)
    print(i,'To-count:',len(str(m.get('to','')).split(',')),'| headers:',[k for k in m.keys()][:12])
    for p in m.walk():
        fn=p.get_filename()
        if fn: (out/f'mail{i}_{fn}').write_bytes(p.get_payload(decode=True))
