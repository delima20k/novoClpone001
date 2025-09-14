
import os
import shutil
import zipfile
import requests
from bs4 import BeautifulSoup
from urllib.parse import urljoin, urlparse

OUTPUT_DIR = 'site_temp'
ZIP_NAME = 'site_clonado.zip'

def download_resource(url, save_path):
    try:
        r = requests.get(url, timeout=15, stream=True)
        r.raise_for_status()
        os.makedirs(os.path.dirname(save_path), exist_ok=True)
        with open(save_path, 'wb') as f:
            for chunk in r.iter_content(1024):
                f.write(chunk)
        return True
    except Exception as e:
        print(f'Erro ao baixar {url}: {e}')
        return False

def process_html(url, html, base_dir):
    soup = BeautifulSoup(html, 'html.parser')
    # Baixar CSS
    for link in soup.find_all('link', rel='stylesheet'):
        href = link.get('href')
        if href and not href.startswith('data:'):
            abs_url = urljoin(url, href)
            local_path = os.path.join(base_dir, 'css', os.path.basename(urlparse(href).path))
            if download_resource(abs_url, local_path):
                link['href'] = os.path.relpath(local_path, base_dir)
    # Baixar JS
    for script in soup.find_all('script', src=True):
        src = script['src']
        if src and not src.startswith('data:'):
            abs_url = urljoin(url, src)
            local_path = os.path.join(base_dir, 'js', os.path.basename(urlparse(src).path))
            if download_resource(abs_url, local_path):
                script['src'] = os.path.relpath(local_path, base_dir)
    # Baixar imagens
    for img in soup.find_all('img', src=True):
        src = img['src']
        if src and not src.startswith('data:'):
            abs_url = urljoin(url, src)
            local_path = os.path.join(base_dir, 'img', os.path.basename(urlparse(src).path))
            if download_resource(abs_url, local_path):
                img['src'] = os.path.relpath(local_path, base_dir)
    # (Opcional: baixar fontes e outros recursos de CSS inline)
    return str(soup)

def clone_site(url):
    # Limpa diretório anterior
    if os.path.exists(OUTPUT_DIR):
        shutil.rmtree(OUTPUT_DIR)
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    print(f'Baixando HTML principal de {url}')
    resp = requests.get(url, timeout=20)
    resp.raise_for_status()
    html = resp.text
    html_local = process_html(url, html, OUTPUT_DIR)
    with open(os.path.join(OUTPUT_DIR, 'index.html'), 'w', encoding='utf-8') as f:
        f.write(html_local)
    # Compacta tudo em ZIP
    with zipfile.ZipFile(ZIP_NAME, 'w', zipfile.ZIP_DEFLATED) as zipf:
        for root, _, files in os.walk(OUTPUT_DIR):
            for file in files:
                abs_path = os.path.join(root, file)
                rel_path = os.path.relpath(abs_path, OUTPUT_DIR)
                zipf.write(abs_path, rel_path)
    print(f'ZIP gerado: {ZIP_NAME}')
    # Limpa pasta temporária
    shutil.rmtree(OUTPUT_DIR)
    print('Limpeza concluída.')

if __name__ == '__main__':
    url = input('URL do site para clonar: ')
    clone_site(url)
    print('Clone finalizado! Baixe o arquivo ZIP gerado.')




