# TODO

- [ ] **Windows Code Signing (Remove "Unknown publisher" warning)**
  - Obtain a Code Signing Certificate (e.g., Azure Trusted Signing, DigiCert, Sectigo, or SSL.com).
  - Add `CSC_LINK` and `CSC_KEY_PASSWORD` as GitHub Actions Secrets in the repository (`electron-builder` will automatically sign every `.exe` during the release build).
