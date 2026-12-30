"""Analyze the resolver with its exact compiler and isolated dependency copies."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
solc = (
    os.environ.get("SOLC_0839")
    or shutil.which("solc")
    or str(Path.home() / ".svm/0.8.39/solc-0.8.39")
)
if not Path(solc).is_file():
    raise SystemExit("Solidity 0.8.39 is required; install it with solc-select or set SOLC_0839")
version = subprocess.check_output([solc, "--version"], text=True)
if "0.8.39" not in version:
    raise SystemExit("Solidity 0.8.39 is required")
with tempfile.TemporaryDirectory(prefix="credentialmesh-slither-") as directory:
    work = Path(directory)
    (work / "src").mkdir()
    (work / "lib/eas").mkdir(parents=True)
    (work / "lib/oz").mkdir(parents=True)
    shutil.copy(root / "contracts/src/CredentialResolver.sol", work / "src")
    shutil.copytree(root / "node_modules/@ethereum-attestation-service/eas-contracts/contracts", work / "lib/eas/contracts")
    shutil.copytree(root / "node_modules/@openzeppelin/contracts", work / "lib/oz/contracts")
    result = subprocess.run([
        "slither", "src/CredentialResolver.sol", "--compile-force-framework", "solc",
        "--solc", solc, "--solc-remaps",
        "@ethereum-attestation-service/eas-contracts/=lib/eas/ @openzeppelin/contracts/=lib/oz/contracts/",
        "--filter-paths", "lib/", "--fail-high"
    ], cwd=work)
    raise SystemExit(result.returncode)
