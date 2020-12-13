// Copyright 2020 Ivan Belokobylskiy <belokobylskij@gmail.com>
// Copyright 2026 Igor Listopad (migration to JavaScript and ucode)
// Licensed to the public under the Apache License 2.0.

'use strict';

import { mkstemp, stat } from 'fs';

function failure(error) {
	return { code: 1, error };
}

function file_path(file) {
	// Pass the unlinked temporary file to child processes through its descriptor.
	return '/proc/self/fd/' + file.fileno();
}

function read_log(log, result, field) {
	log.seek(0);
	const output = log.read(16385) ?? '';
	result[field] = substr(output, 0, 16384);
	if (length(output) > 16384)
		result[field + '_truncated'] = true;
}

function run(command, separate_errors) {
	// Keep command output writable if the request ends while it is running.
	const log = mkstemp();
	const errors = separate_errors ? mkstemp() : log;
	if (!log || !errors)
		return failure('log_failed');

	const code = system([
		'/bin/sh', '-c', 'log=$1; errors=$2; shift 2; exec "$@" >>"$log" 2>>"$errors"',
		'jntools', file_path(log), file_path(errors), ...command
	]) ?? 1;

	const result = { code };
	read_log(log, result, 'output');
	if (separate_errors)
		read_log(errors, result, 'stderr');
	return result;
}

function run_locked(command, separate_errors) {
	const result = run([ '/usr/bin/flock', '-n', '-E', '75', '/var/lock/jntools.lock', ...command ], separate_errors);
	return result.code == 75 ? failure('busy') : result;
}

export function execute(args) {
	if (args.command !== 'soft_reset' && args.command !== 'erase_pdm')
		return failure('invalid_command');

	if (args.baudrate !== '115200' && args.baudrate !== '1000000')
		return failure('invalid_baudrate');

	return run_locked([ '/usr/bin/env', 'BAUDRATE=' + args.baudrate, '/usr/bin/jntool', args.command ], true);
};

export function flash(image, url, expected_size) {
	if (url != null) {
		const scheme = type(url) == 'string' && match(url, /^(https?):\/\/[^[:space:][:cntrl:]]+$/i);
		if (!scheme)
			return failure('invalid_url');

		image = mkstemp();
		if (!image)
			return failure('tempfile_failed');

		url = lc(scheme[1]) + substr(url, length(scheme[1]));
		const download = run([ '/bin/uclient-fetch', '-T', '10', '-O', file_path(image), '--', url ]);
		if (download.code != 0)
			return download;
	}

	const path = type(image) == 'resource' ? file_path(image) : null;
	const image_size = path ? stat(path)?.size : null;
	if (!image_size || (url == null && image_size != expected_size))
		return failure('invalid_firmware');

	return run_locked([ '/usr/bin/jnflash', path, '-q' ]);
};
