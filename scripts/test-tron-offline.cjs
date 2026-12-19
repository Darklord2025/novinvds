// Operator test tooling only. Public BIP-39 fixture. Never supply wallet secrets.
const assert=require("node:assert/strict");
const path=require("node:path");
const fs=require("node:fs");
const root=process.env.TRON_TEST_TOOLS;
if(!root)throw Error("Set TRON_TEST_TOOLS to the isolated test dependency directory");
const {TronWeb}=require(path.join(root,"tronweb"));
const {HDNodeWallet,SigningKey,keccak256}=require(path.join(root,"ethers"));
const branch="m/44'/195'/0'/0";
const fixture="abandon ".repeat(11)+"about";
const xpub=HDNodeWallet.fromPhrase(fixture,"",branch).neuter().extendedKey;
const publicBranch=HDNodeWallet.fromExtendedKey(xpub);
for(const index of [0,1,7]){
  const pub=publicBranch.deriveChild(index).publicKey;
  const digest=keccak256("0x"+SigningKey.computePublicKey(pub,false).slice(4));
  const address=TronWeb.address.fromHex("41"+digest.slice(-40));
  assert.equal(address,TronWeb.fromMnemonic(fixture,branch+"/"+index).address);
}
console.log("TRON public-only derivation matched TronWeb at indices 0, 1, 7.");
if(process.argv[2]){
  const {PNG}=require(path.join(root,"pngjs"));
  const decode=require(path.join(root,"jsqr"));
  const png=PNG.sync.read(fs.readFileSync(process.argv[2]));
  const qr=decode(new Uint8ClampedArray(png.data),png.width,png.height);
  assert.equal(qr?.data,"TJRabPrwbZy45sbavfcjinPJC18kjpRTv8");
  console.log("Independent QR decoder matched the exact displayed test address.");
}
