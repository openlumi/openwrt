// Copyright 2020 Ivan Belokobylskiy <belokobylskij@gmail.com>
// Copyright 2026 Igor Listopad (migration to JavaScript and ucode)
// Licensed to the public under the Apache License 2.0.

'use strict';
'require view';
'require form';
'require fs';
'require request';
'require ui';

const errors = {
	busy: _('Another operation is already in progress.'),
	download_failed: _('Unable to download the firmware.'),
	invalid_firmware: _('The firmware file is empty, incomplete, or unreadable.'),
	invalid_source: _('Specify either a firmware file or a URL.'),
	invalid_url: _('Enter a valid HTTP or HTTPS firmware URL.'),
	log_failed: _('Unable to capture command output.'),
	tempfile_failed: _('Unable to open a temporary firmware file.')
};

function callFlash(params) {
	const data = new FormData();
	data.set('token', L.env.token);
	for (const [field, value] of Object.entries(params))
		data.set(field, value);

	return request.post(L.url('admin', 'system', 'smptools', 'flash'), data).then(response => {
		if (!response.ok)
			throw new Error(_('Flash request failed (HTTP %d).').format(response.status));

		return response.json();
	});
}

return view.extend({
	handleSaveApply: null,
	handleSave: null,
	handleReset: null,

	showConfirmation(title, contents, onContinue, onCancel = ui.hideModal) {
		ui.showModal(title, contents.concat(E('div', { 'class': 'right' }, [
			E('button', { 'class': 'btn cbi-button-neutral', 'click': onCancel }, _('Cancel')),
			' ',
			E('button', {
				'class': 'btn cbi-button-action important',
				'click': ui.createHandlerFn(this, onContinue)
			}, _('Continue'))
		])));
	},

	showResult(message, output, truncated) {
		ui.showModal(_('Zigbee firmware'), [
			E('p', [ message ]),
			output ? E('pre', [ output, truncated ? '\n' + _('[Output truncated]') : '' ]) : '',
			E('div', { 'class': 'right' }, E('button', {
				'class': 'btn cbi-button-neutral',
				'click': ui.hideModal
			}, _('Dismiss')))
		]);
	},

	flash(params, status) {
		ui.showModal(_('Zigbee firmware'), E('p', { 'class': 'spinning' }, [ status ]));

		return callFlash(params).then(result => {
			if (!result || typeof result.code !== 'number')
				throw new Error(_('Invalid response from smptools.'));

			const detail = Object.prototype.hasOwnProperty.call(errors, result.error) ? errors[result.error] : '';
			const message = result.code === 0 ? _('Firmware uploaded.') :
				detail || _('Flashing failed (exit code %d).').format(result.code);

			this.showResult(message, result.output, result.output_truncated);
		}).catch(error => {
			this.showResult(_('Unable to get the result.'), error.message);
		});
	},

	handleFlashUrl(url) {
		this.showConfirmation(_('Download and flash Zigbee firmware?'), [
			E('p', [ url ]),
			E('p', _('Click Continue to download and flash the firmware.'))
		], () => this.flash({ url }, _('Downloading and flashing…')));
	},

	handleUpload() {
		const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
		const path = '/tmp/smptools-' + id + '.bin';

		return ui.uploadFile(path).then(file => {
			this.showConfirmation(_('Flash Zigbee firmware?'), [
				E('p', [
					_("Verify that the uploaded firmware's size and checksums match those of the original file."),
					E('br'),
					_('Click Continue to flash the firmware.')
				]),
				E('p', [ file.name ]),
				E('ul', [
					file.size != null ? E('li', [ '%s: %1024.2mB'.format(_('Size'), file.size) ]) : '',
					file.checksum ? E('li', [ '%s: %s'.format(_('MD5'), file.checksum) ]) : '',
					file.sha256sum ? E('li', [ '%s: %s'.format(_('SHA256'), file.sha256sum) ]) : ''
				])
			], () => this.flash({ firmware: id, size: file.size }, _('Flashing…')),
			() => fs.remove(path).finally(ui.hideModal));
		}, () => {});
	},

	render() {
		const map = new form.JSONMap({ firmware: { '.type': 'firmware' } },
			_('nRF52840 Zigbee utility'),
			_('Before flashing firmware, make sure no other process is using the Zigbee chip’s UART port.'));
		const firmware = map.section(form.NamedSection, 'firmware', 'firmware',
			_('Firmware'), _('Use firmware compatible with the installed Zigbee module.'));

		const view = this;
		const url = firmware.option(form.DummyValue, 'url', _('From URL'));
		url.renderWidget = function(sectionId) {
			const input = E('input', {
				'id': this.cbid(sectionId),
				'class': 'cbi-input-text',
				'type': 'url',
				'pattern': '[Hh][Tt][Tt][Pp][Ss]?://\\S+',
				'required': '',
				'placeholder': 'https://…'
			});

			return E('form', {
				'class': 'control-group',
				'submit': ev => {
					ev.preventDefault();
					view.handleFlashUrl(input.value);
				}
			}, [
				input,
				E('button', { 'class': 'cbi-button cbi-button-action', 'type': 'submit' }, _('Download Firmware…'))
			]);
		};

		const upload = firmware.option(form.Button, 'file', _('From file'));
		upload.inputstyle = 'action important';
		upload.inputtitle = _('Upload Firmware…');
		upload.onclick = () => this.handleUpload();

		return map.render();
	}
});
