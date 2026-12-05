// Copyright 2020 Ivan Belokobylskiy <belokobylskij@gmail.com>
// Copyright 2026 Igor Listopad (migration to JavaScript and ucode)
// Licensed to the public under the Apache License 2.0.

'use strict';
'require view';
'require form';
'require fs';
'require request';
'require rpc';
'require ui';

const errors = {
	busy: _('Another operation is already in progress.'),
	invalid_baudrate: _('Invalid baud rate.'),
	invalid_command: _('Invalid command.'),
	invalid_firmware: _('The firmware file is empty, incomplete, or unreadable.'),
	invalid_source: _('Specify either a firmware file or a URL.'),
	invalid_url: _('Enter a valid HTTP or HTTPS firmware URL.'),
	log_failed: _('Unable to capture command output.'),
	tempfile_failed: _('Unable to open a temporary firmware file.'),
	unknown_operation: _('Unknown operation.')
};

const callExec = rpc.declare({
	object: 'jntools',
	method: 'exec',
	params: [ 'command', 'baudrate' ],
	reject: true
});

function callFlash(params) {
	const data = new FormData();
	data.set('token', L.env.token);
	for (const [field, value] of Object.entries(params))
		data.set(field, value);

	return request.post(L.url('admin', 'system', 'jntools', 'flash'), data).then(response => {
		if (!response.ok)
			throw new Error(_('Flash request failed (HTTP %d).').format(response.status));

		return response.json();
	});
}

return view.extend({
	handleSaveApply: null,
	handleSave: null,
	handleReset: null,

	showConfirmation(title, contents, action, callback, cancel = ui.hideModal) {
		ui.showModal(title, contents.concat(E('div', { 'class': 'right' }, [
			E('button', {
				'class': 'btn cbi-button-neutral',
				'click': cancel
			}, _('Cancel')),
			' ',
			E('button', {
				'class': 'btn cbi-button-action important',
				'click': ui.createHandlerFn(this, callback)
			}, action)
		])));
	},

	showResult(title, message, { error, output, stderr, output_truncated, stderr_truncated }) {
		const detail = Object.prototype.hasOwnProperty.call(errors, error) ? errors[error] : '';
		const truncated = '\n' + _('[Output truncated]');
		ui.showModal(title, [
			message ? E('p', [ message ]) : '',
			detail ? E('p', [ detail ]) : '',
			output ? E('pre', [ output, output_truncated ? truncated : '' ]) : '',
			stderr ? E('div', [ E('h5', _('Errors')), E('pre', [ stderr, stderr_truncated ? truncated : '' ]) ]) : '',
			E('div', { 'class': 'right' }, E('button', {
				'class': 'btn cbi-button-neutral',
				'click': ui.hideModal
			}, _('Dismiss')))
		]);
	},

	runOperation(title, action, { command, status }) {
		const progress = command ? _('Sending %s…').format(command) : status;
		ui.showModal(title, E('p', { 'class': 'spinning' }, [ progress ]));

		return Promise.resolve().then(action).then(result => {
			if (!result || typeof result.code !== 'number')
				throw new Error(_('Invalid response from jntools.'));

			let message;
			if (result.code !== 0)
				message = command ? _('The %s command failed with exit code %d.').format(command, result.code) :
					_('Command failed with exit code %d.').format(result.code);
			else if (command)
				message = _('Command sent.');

			if (!message && !result.output && !result.stderr) {
				ui.hideModal();
				return;
			}

			this.showResult(title, message, result);
		}).catch(error => {
			this.showResult(title, _('Unable to get the result.'), { output: error.message });
		});
	},

	handleFlashUrl(url) {
		const title = _('Download and flash Zigbee firmware?');
		this.showConfirmation(title, [
			E('p', [ url ]),
			E('p', _('Click Continue to download and flash the firmware.'))
		], _('Continue'),
			() => this.runOperation(_('Zigbee firmware'), () => callFlash({ url }),
				{ status: _('Downloading and flashing…') }));
	},

	handleUpload() {
		const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
		const path = '/tmp/jntools-' + id + '.bin';
		return ui.uploadFile(path).then(file => {
			const title = _('Flash Zigbee firmware?');
			this.showConfirmation(title, [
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
			], _('Continue'), () => this.runOperation(_('Zigbee firmware'), () => callFlash({ firmware: id, size: file.size }),
				{ status: _('Flashing…') }),
				() => fs.remove(path).finally(ui.hideModal));
		}, () => {});
	},

	handleErasePdm(baudrate) {
		if (!confirm(_('Erase all saved Zigbee data, including device pairings?')))
			return;

		return this.runOperation(_('Zigbee chip command'), () => callExec('erase_pdm', baudrate), { command: 'jntool erase_pdm' });
	},

	render() {
		const map = new form.JSONMap({
			tools: { '.type': 'tools' },
			firmware: { '.type': 'firmware' },
			commands: { '.type': 'commands' }
		}, _('JN51XX Zigbee utility'),
			_('Before flashing firmware or sending commands, make sure no other process is using the Zigbee chip’s UART port.'));

		const tools = map.section(form.NamedSection, 'tools', 'tools');
		const firmware = tools.option(form.SectionValue, 'firmware', form.NamedSection,
			'firmware', 'firmware', _('Firmware'), _('Use firmware compatible with the installed Zigbee module.')).subsection;

		const url = firmware.option(form.DummyValue, 'url', _('From URL'));
		const view = this;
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

		const commands = tools.option(form.SectionValue, 'commands', form.NamedSection,
			'commands', 'commands', _('Commands'),
			_('The Zigbee chip firmware must support the selected command.')).subsection;

		const baudrate = commands.option(form.ListValue, 'baudrate', _('Baud rate'));
		baudrate.value('115200');
		baudrate.value('1000000');
		baudrate.default = '115200';

		const reset = commands.option(form.Button, 'reset', _('Restart the Zigbee chip'));
		reset.inputstyle = 'action important';
		reset.inputtitle = _('Soft reset');
		reset.onclick = (_ev, sectionId) => this.runOperation(_('Zigbee chip command'),
			() => callExec('soft_reset', baudrate.formvalue(sectionId)), { command: 'jntool soft_reset' });

		const erase = commands.option(form.Button, 'erase', _('Clear Zigbee data'));
		erase.inputstyle = 'negative important';
		erase.inputtitle = _('Erase PDM');
		erase.onclick = (_ev, sectionId) => this.handleErasePdm(baudrate.formvalue(sectionId));

		return map.render();
	}
});
