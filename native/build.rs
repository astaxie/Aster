fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        println!("cargo:rerun-if-changed=aster.rc");
        println!("cargo:rerun-if-changed=../build/icons/win/icon.ico");
        embed_resource::compile("aster.rc", embed_resource::NONE)
            .manifest_required()
            .expect("Failed to embed the Aster Windows icon");
    }
}
