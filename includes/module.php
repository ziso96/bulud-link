<?php
// Settings that make this copy of the core "Li.nk"
const APP_MODULE = [
    'name'      => './bulud Li.nk',
    'slug'      => 'link',
    'tag'       => 'Li.nk',
    'color'     => '#f43f5e',
    'session'   => 'bulud_link_sid',
    'pitch'     => 'Short links: custom names, passwords, expiry dates, click limits and click statistics that store no IP addresses.',
    'usage_sql' => 'SELECT COALESCE(SUM(bytes), 0) FROM links WHERE user_id = ?',
];
