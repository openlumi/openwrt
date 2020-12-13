// Copyright 2020 Ivan Belokobylskiy <belokobylskij@gmail.com>
// Copyright 2026 Igor Listopad (migration to JavaScript and ucode)
// Licensed to the public under the Apache License 2.0.

'use strict';

import { lstat, open, unlink } from 'fs';
import { flash } from 'luci.jntools';

return {
	action_flash: function() {
		const acl = ctx.authacl?.['access-group']?.['luci-app-jntools'];
		if (!ctx.authsession || !('write' in acl)) {
			http.status(403, 'Forbidden');
			return;
		}

		const firmware = http.formvalue('firmware');
		const url = http.formvalue('url');
		let image;
		if (url == null && type(firmware) == 'string' && match(firmware, /^[0-9a-f]{32}$/)) {
			const path = '/tmp/jntools-' + firmware + '.bin';
			if (lstat(path)?.type == 'file') {
				image = open(path, 'r');
				if (!image || !unlink(path))
					image = null;
			}
		}
		const result = (firmware == null) == (url == null)
			? { code: 1, error: 'invalid_source' }
			: flash(image, url, +http.formvalue('size'));

		http.prepare_content('application/json; charset=UTF-8');
		http.write_json(result);
	}
};
