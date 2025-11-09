// Copyright 2020 Ivan Belokobylskiy <belokobylskij@gmail.com>
// Copyright 2026 Igor Listopad (migration to JavaScript and ucode)
// Licensed to the public under the Apache License 2.0.

'use strict';

import { lstat, mkstemp, open, stat, unlink } from 'fs';

function failure(error) {
	return { code: 1, error };
}

function file_path(file) {
	// Pass unlinked temporary files to child processes through their descriptors.
	return '/proc/self/fd/' + file.fileno();
}

function run(command) {
	const log = mkstemp();
	if (!log)
		return failure('log_failed');

	const code = system([
		'/bin/sh', '-c', 'log=$1; shift; exec "$@" >>"$log" 2>&1',
		'smptools', file_path(log), ...command
	]) ?? 1;

	log.seek(0);
	const output = log.read(16385) ?? '';
	return { code, output: substr(output, 0, 16384), output_truncated: length(output) > 16384 };
}

function flash(firmware, url, expected_size) {
	if ((firmware == null) == (url == null))
		return failure('invalid_source');

	let image;
	if (url != null) {
		const scheme = type(url) == 'string' && match(url, /^(https?):\/\/[^[:space:][:cntrl:]]+$/i);
		if (!scheme)
			return failure('invalid_url');

		image = mkstemp();
		if (!image)
			return failure('tempfile_failed');

		url = lc(scheme[1]) + substr(url, length(scheme[1]));
		const download = run([ '/bin/uclient-fetch', '-T', '10', '-O', file_path(image), '--', url ]);
		if (download.code != 0) {
			download.error = download.error ?? 'download_failed';
			return download;
		}
	}
	else if (type(firmware) == 'string' && match(firmware, /^[0-9a-f]{32}$/)) {
		const path = '/tmp/smptools-' + firmware + '.bin';
		if (lstat(path)?.type == 'file') {
			image = open(path, 'r');
			if (!image || !unlink(path))
				image = null;
		}
	}

	const path = type(image) == 'resource' ? file_path(image) : null;
	const size = path ? stat(path)?.size : null;
	if (!size || (url == null && size != expected_size))
		return failure('invalid_firmware');

	const result = run([ '/usr/bin/flock', '-n', '-E', '75', '/var/lock/smptools.lock', '/usr/bin/smpflash', path ]);
	return result.code == 75 ? failure('busy') : result;
}

return {
	action_flash: function() {
		const acl = ctx.authacl?.['access-group']?.['luci-app-smptools'];
		if (!ctx.authsession || !('write' in acl)) {
			http.status(403, 'Forbidden');
			return;
		}

		const result = flash(http.formvalue('firmware'), http.formvalue('url'), +http.formvalue('size'));
		http.prepare_content('application/json; charset=UTF-8');
		http.write_json(result);
	}
};
