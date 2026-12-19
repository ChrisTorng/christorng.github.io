"""Install only the three allowlisted publication pages from an offline content bundle."""
import argparse
import json
from pathlib import Path
import re
from urllib.parse import urlsplit
from snapshot import sanitized

ROOT = Path(__file__).resolve().parents[1]
ROUTES = {'/projects/':'projects.json','/about/':'about.json',
          '/about/public-piano/':'about/public-piano.json'}
CAP = 512 * 1024
PROJECT_IMAGE = re.compile(r'/project-images/([a-z0-9-]{1,100}\.webp)')

def checked_text(value, size):
    if not isinstance(value, str) or not 0 < len(value.strip()) <= size:
        raise ValueError('Invalid site page field')
    return value

def checked_link(value):
    text = checked_text(value,2500)
    u = urlsplit(text)
    if u.scheme != 'https' or not u.hostname or u.username or u.password or re.search(r'\s|\\', text):
        raise ValueError('Invalid project link')
    return text

def project_catalog(page):
    groups = page.get('categories')
    dates = page.get('dates')
    if not isinstance(groups,list) or not 1<=len(groups)<=60 or not isinstance(dates,dict):
        raise ValueError('Invalid project catalog')
    cats=[]
    for c in groups:
        if not isinstance(c,dict) or not isinstance(c.get('projects'),list) or len(c['projects'])>300:
            raise ValueError('Invalid project group')
        projects=[]
        for p in c['projects']:
            out={field:checked_text(p.get(field),length) for field,length in (('title',300),('description',2500))}
            out.update({key:checked_link(p[key]) for key in ('href','demoHref','relatedHref') if key in p})
            if 'relatedLabel' in p:
                out['relatedLabel']=checked_text(p['relatedLabel'],100)
            if ('relatedLabel' in out)!=('relatedHref' in out):
                raise ValueError('Project related links require a label and URL')
            if 'imgSrc' in p:
                img=checked_text(p['imgSrc'],2500)
                out['imgSrc']=img if PROJECT_IMAGE.fullmatch(img) else checked_link(img)
            if 'archived' in p:
                if not isinstance(p['archived'],bool):
                    raise ValueError('Invalid project archive status')
                out['archived']=p['archived']
            projects.append(out)
        cats.append({'title':checked_text(c.get('title'),150),'projects':projects})
    if any(not re.fullmatch(r'[a-zA-Z0-9._-]{1,150}',k) or not isinstance(v,str) or len(v)>40 for k,v in dates.items()):
        raise ValueError('Invalid project date')
    return {'categories':cats,'dates':dates}

def read(path):
    if path.stat().st_size > CAP:
        raise ValueError('Content bundle is too large')
    doc=json.loads(path.read_text(encoding='utf-8'))
    if not isinstance(doc,dict) or doc.keys()!=ROUTES.keys():
        raise ValueError('Unexpected site page in bundle')
    result={}
    for route,page in doc.items():
        if not isinstance(page,dict) or set(page)!=({'title','body','categories','dates'} if route=='/projects/' else {'title','body'}):
            raise ValueError('Unexpected fields in site page')
        row={'title':checked_text(page['title'],200),'body':sanitized(checked_text(page['body'],250_000))}
        if route=='/projects/':
            row.update(project_catalog(page))
        result[route]=row
    return result

def install(root, candidate=None, project_images=None):
    seed=read(root/'fixtures/site-pages.json')
    content=read(candidate) if candidate else seed
    catalog=root/'public'/'catalog'
    if not (catalog/'index.json').is_file():
        raise ValueError('Restore the verified public catalog first')
    changed=[]
    local_images={PROJECT_IMAGE.fullmatch(p['imgSrc'])[1]
        for group in content['/projects/']['categories'] for p in group['projects']
        if 'imgSrc' in p and PROJECT_IMAGE.fullmatch(p['imgSrc'])}
    validated={}
    for name in sorted(local_images):
        if project_images is None:
            raise ValueError('A listed project image was not provided')
        src=project_images/name
        if not src.is_file() or src.is_symlink() or not 12<src.stat().st_size<=256_000:
            raise ValueError('Invalid project image file')
        data=src.read_bytes()
        if data[:4]!=b'RIFF' or data[8:12]!=b'WEBP' or int.from_bytes(data[4:8],'little')+8!=len(data):
            raise ValueError('A project image is not WebP')
        validated[name]=data
    if validated:
        imgdir=root/'public'/'project-images'
        imgdir.mkdir(exist_ok=True)
        for name,data in validated.items():
            (imgdir/name).write_bytes(data)
    for route,page in content.items():
        dest=catalog/ROUTES[route]
        dest.parent.mkdir(parents=True,exist_ok=True)
        dest.write_text(json.dumps(page,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
        if page!=seed[route]:
            changed.append(route)
    return sorted(changed)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--candidate',type=Path)
    p.add_argument('--project-images',type=Path)
    p.add_argument('--report',type=Path)
    p.add_argument('--root',type=Path,default=ROOT)
    args=p.parse_args()
    changes=install(args.root,args.candidate,args.project_images)
    if args.report:
        args.report.write_text(json.dumps(changes),encoding='utf-8')
    print('Prepared site content pages offline; changed from reviewed baseline:',changes)
