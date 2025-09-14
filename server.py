# server.py
import os
from flask import Flask, request, send_file, jsonify
from clonador_robo import clone_site

app = Flask(__name__)

@app.route('/clonar', methods=['POST'])
def clonar():
    data = request.get_json()
    url = data.get('url')
    if not url:
        return jsonify({'erro': 'URL não informada'}), 400
    clone_site(url)
    zip_path = 'site_clonado.zip'
    if os.path.exists(zip_path):
        return jsonify({'zip_url': '/download'})
    return jsonify({'erro': 'Falha ao clonar'}), 500

@app.route('/download', methods=['GET'])
def download():
    zip_path = 'site_clonado.zip'
    if os.path.exists(zip_path):
        response = send_file(zip_path, as_attachment=True)
        os.remove(zip_path)  # Apaga após download
        return response
    return 'Arquivo não encontrado', 404

if __name__ == '__main__':
    app.run(port=5000)