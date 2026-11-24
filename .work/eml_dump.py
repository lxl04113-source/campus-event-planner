import sys, email, re, html, pathlib
from email import policy
src=pathlib.Path(sys.argv[1]); out=pathlib.Path(sys.argv[2])
for i,f in enumerate(sorted(src.glob('*.eml')),1):
    m=email.message_from_bytes(f.read_bytes(),policy=policy.default)
    parts=[]; atts=[]
    for p in m.walk():
        ct=p.get_content_type(); fn=p.get_filename()
        if fn: atts.append((fn,ct,len(p.get_payload(decode=True) or b''))); continue
        if ct in('text/plain','text/html'): parts.append((ct,p.get_content()))
    txt=next((c for t,c in parts if t=='text/plain'),None)
    if txt is None:
        h=next((c for t,c in parts if t=='text/html'),'')
        h=re.sub(r'(?is)<(script|style).*?</\1>','',h)
        h=re.sub(r'(?i)<br\s*/?>|</p>|</div>|</tr>|</li>|</h\d>','\n',h)
        h=re.sub(r'(?i)<a [^>]*href="([^"]+)"[^>]*>','[\1] ',h)
        txt=html.unescape(re.sub(r'<[^>]+>','',h))
    txt=re.sub(r'\n[ \t\xa0]*\n(\s*\n)+','\n\n',txt)
    hdr=f"FILE: {f.name}\nSubject: {m['subject']}\nDate: {m['date']}\nFrom-domain: {str(m['from']).split('@')[-1].rstrip('>')}\nAttachments: {atts}\nTypes: {[t for t,_ in parts]}\n"
    (out/f'mail{i}.txt').write_text(hdr+'\n'+txt,encoding='utf-8')
    print(i,f.name[:40],len(txt),atts)
