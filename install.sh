#!/usr/bin/env bash
# Axon Self-Hosted Multi-OS Native Toolchain Installer (Linux & macOS)
# Usage:
#   Local checkout : ./install.sh
#   Release install: curl -fsSL https://raw.githubusercontent.com/Khangdz82/Axon/master/install.sh -o install.sh && sh install.sh
#   Uninstall      : ./install.sh --uninstall
set -euo pipefail

AXON_VERSION="${AXON_VERSION:-1.2.4}"
AXON_REPO="${AXON_REPO:-Khangdz82/Axon}"
AXON_ROOT="${AXON_HOME:-${HOME}/.axon}"
INSTALL_BIN="${AXON_ROOT}/bin"
INSTALL_STD="${AXON_ROOT}/std"
AXC_BIN="${INSTALL_BIN}/axc"

# Strict validation of version & repo inputs (CWE-78 / CWE-22 defense)
if ! printf '%s' "${AXON_VERSION}" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+([-.][A-Za-z0-9]+)?$'; then
    echo "[-] Invalid AXON_VERSION format: ${AXON_VERSION}" >&2
    exit 1
fi
if ! printf '%s' "${AXON_REPO}" | grep -Eq '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$' || printf '%s' "${AXON_REPO}" | grep -Fq '..'; then
    echo "[-] Invalid AXON_REPO format: ${AXON_REPO}" >&2
    exit 1
fi
# Strict validation of AXON_ROOT against shell metacharacters & newlines (CWE-78)
if [ -z "${AXON_ROOT}" ] || printf '%s' "${AXON_ROOT}" | grep -Eq '["`$;|&<>'\''\\[:cntrl:]]'; then
    echo "[-] Invalid AXON_HOME path (contains disallowed shell metacharacters): ${AXON_ROOT}" >&2
    exit 1
fi

if [ "${1:-}" = "--uninstall" ]; then
    case "${AXON_ROOT}" in
        ""|"/"|"."|".."|"${HOME}"|"${HOME}/")
            echo "[-] Refusing to remove unsafe AXON_HOME path: ${AXON_ROOT}" >&2
            exit 1
            ;;
    esac
    rm -rf "${AXON_ROOT}"
    echo "[+] Uninstalled Axon from ${AXON_ROOT}"
    exit 0
fi

OS_NAME="$(uname -s)"
ARCH_NAME="$(uname -m)"
TARGET=""
case "${OS_NAME}-${ARCH_NAME}" in
    Linux-x86_64|Linux-amd64)   TARGET="linux-x64" ;;
    Linux-aarch64|Linux-arm64)  TARGET="linux-arm64" ;;
    Darwin-arm64|Darwin-aarch64) TARGET="macos-arm64" ;;
    Darwin-x86_64)              TARGET="macos-x64" ;;
    *)
        echo "[-] Unsupported platform: ${OS_NAME}-${ARCH_NAME}" >&2
        exit 1
        ;;
esac

echo "[*] Installing Axon v${AXON_VERSION} (${TARGET}) to ${AXON_ROOT}..."
mkdir -p "${INSTALL_BIN}" "${INSTALL_STD}"

# Require explicit `--local` to install from CWD (prevents CWD binary hijack on curl|sh — CWE-426)
INSTALLED_LOCAL=0
if [ "${1:-}" = "--local" ]; then
    if [ -f "./bin/axc" ] && [ -d "./std" ]; then
        cp "./bin/axc" "${AXC_BIN}"
        INSTALLED_LOCAL=1
    elif [ "${TARGET}" = "linux-x64" ] && [ -f "./bin/axc-linux-x64" ] && [ -d "./std" ]; then
        cp "./bin/axc-linux-x64" "${AXC_BIN}"
        INSTALLED_LOCAL=1
    elif [ "${TARGET}" = "macos-arm64" ] && [ -f "./bin/axc-macos-arm64" ] && [ -d "./std" ]; then
        cp "./bin/axc-macos-arm64" "${AXC_BIN}"
        INSTALLED_LOCAL=1
    else
        echo "[-] --local specified but ./bin/axc* or ./std not found in current directory" >&2
        exit 1
    fi
fi

if [ "${INSTALLED_LOCAL}" = "1" ]; then
    rm -rf "${INSTALL_STD}"
    mkdir -p "${INSTALL_STD}"
    cp -R ./std/. "${INSTALL_STD}/"
    for f in AXON_LLM_SPEC.md axon_mcp.json; do
        [ -f "./${f}" ] && cp "./${f}" "${AXON_ROOT}/"
    done
else
    TMP_DIR="$(mktemp -d)"
    trap 'rm -rf "${TMP_DIR}"' EXIT

    ARCHIVE="axon-v${AXON_VERSION}-${TARGET}.tar.gz"
    BASE_URL="https://github.com/${AXON_REPO}/releases/download/v${AXON_VERSION}"
    ARCHIVE_URL="${BASE_URL}/${ARCHIVE}"
    SUMS_URL="${BASE_URL}/SHA256SUMS.txt"

    echo "[*] Downloading ${ARCHIVE_URL}..."
    if command -v curl >/dev/null 2>&1; then
        curl -fsSL --proto '=https' --tlsv1.2 "${ARCHIVE_URL}" -o "${TMP_DIR}/${ARCHIVE}"
        curl -fsSL --proto '=https' --tlsv1.2 "${SUMS_URL}" -o "${TMP_DIR}/SHA256SUMS.txt"
    elif command -v wget >/dev/null 2>&1; then
        wget -q --https-only --secure-protocol=TLSv1_2 "${ARCHIVE_URL}" -O "${TMP_DIR}/${ARCHIVE}"
        wget -q --https-only --secure-protocol=TLSv1_2 "${SUMS_URL}" -O "${TMP_DIR}/SHA256SUMS.txt"
    else
        echo "[-] Neither curl nor wget is available." >&2
        exit 1
    fi

    EXPECTED_SHA="$(awk -v f="${ARCHIVE}" '$2 == f || $2 == ("*" f) { print $1; exit }' "${TMP_DIR}/SHA256SUMS.txt")"
    if [ -z "${EXPECTED_SHA}" ]; then
        echo "[-] Checksum entry for ${ARCHIVE} not found in SHA256SUMS.txt; aborting." >&2
        exit 1
    fi
    if command -v sha256sum >/dev/null 2>&1; then
        ACTUAL_SHA="$(sha256sum "${TMP_DIR}/${ARCHIVE}" | awk '{ print $1 }')"
    elif command -v shasum >/dev/null 2>&1; then
        ACTUAL_SHA="$(shasum -a 256 "${TMP_DIR}/${ARCHIVE}" | awk '{ print $1 }')"
    else
        echo "[-] Neither sha256sum nor shasum found to verify download integrity." >&2
        exit 1
    fi
    if [ "${ACTUAL_SHA}" != "${EXPECTED_SHA}" ]; then
        echo "[-] SHA-256 mismatch for ${ARCHIVE}! Expected ${EXPECTED_SHA}, got ${ACTUAL_SHA}" >&2
        exit 1
    fi
    echo "[+] SHA-256 verified (${ACTUAL_SHA})"

    tar -xzf "${TMP_DIR}/${ARCHIVE}" -C "${TMP_DIR}"
    cp "${TMP_DIR}/bin/axc" "${AXC_BIN}"
    rm -rf "${INSTALL_STD}"
    mkdir -p "${INSTALL_STD}"
    cp -R "${TMP_DIR}/std/." "${INSTALL_STD}/"
    for f in AXON_LLM_SPEC.md axon_mcp.json; do
        [ -f "${TMP_DIR}/${f}" ] && cp "${TMP_DIR}/${f}" "${AXON_ROOT}/"
    done
fi

chmod +x "${AXC_BIN}"

SHELL_PROFILE="${HOME}/.bashrc"
[ -f "${HOME}/.zshrc" ] && SHELL_PROFILE="${HOME}/.zshrc"
if ! printf '%s' "${PATH}" | grep -Fq "${INSTALL_BIN}" && ! grep -Fq "${INSTALL_BIN}" "${SHELL_PROFILE}" 2>/dev/null; then
    printf '\nexport PATH='\''%s'\'':"$PATH"\n' "${INSTALL_BIN}" >> "${SHELL_PROFILE}"
    echo "[+] Added ${INSTALL_BIN} to PATH in ${SHELL_PROFILE}"
fi

echo "[+] Installed Axon v${AXON_VERSION} (${TARGET}) to ${AXON_ROOT}"
"${AXC_BIN}" version
