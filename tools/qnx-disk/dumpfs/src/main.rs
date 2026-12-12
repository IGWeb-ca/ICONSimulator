// dumpfs IMAGE OFFSET OUT: copy every file of the QNX 2 volume at byte OFFSET
// of IMAGE into the folder OUT, and list each entry in OUT.list (tab separated:
// path, d/f, size, blocks, first block, group, member, attributes, group and
// other permissions, the raw date pair, the date).
use std::io::Cursor;
use qnx2fs::{Volume, Entry};
fn walk(v:&mut Volume<Cursor<Vec<u8>>>, dir:&Entry, out:&str, list:&mut String){
    let ents = match v.list_dir(dir,false){Ok(e)=>e,Err(e)=>{list.push_str(&format!("ERR {} {:?}\n",dir.path,e));return}};
    for e in ents {
        let date = e.modified().map(qnx2fs::format_date).unwrap_or_default();
        list.push_str(&format!("{}\t{}\t{}\t{}\t{}\t{}\t{}\t{}\t{}\t{}\t{}\t{}\t{}\n", e.path, if e.is_dir{"d"}else{"f"}, e.size, e.blocks, e.first, e.group, e.member, e.attr, e.group_perms, e.other_perms, e.date[0], e.date[1], date));
        let p = format!("{}{}", out, e.path);
        if e.is_dir { std::fs::create_dir_all(&p).ok(); walk(v,&e,out,list); }
        else if let Ok(data)=v.read_file(&e, usize::MAX) { std::fs::write(&p,data).ok(); }
    }
}
fn main(){
    let a:Vec<String>=std::env::args().collect();
    let img=std::fs::read(&a[1]).unwrap();
    let off:u64=a[2].parse().unwrap();
    let out=&a[3];
    let mut v=Volume::open(Cursor::new(img),off).expect("open");
    std::fs::create_dir_all(out).unwrap();
    let root=v.root();
    let mut list=String::new();
    walk(&mut v,&root,out,&mut list);
    std::fs::write(format!("{}.list",out),list).unwrap();
    println!("total {} free {}", v.total_blocks(), v.free_blocks());
}
