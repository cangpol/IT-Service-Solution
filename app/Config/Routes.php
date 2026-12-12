<?php

use CodeIgniter\Router\RouteCollection;

/** @var RouteCollection $routes */
$routes->setAutoRoute(false);

// ---- Publik ----
$routes->get('/', 'Home::index');
$routes->get('kb', 'Kb::index');
$routes->get('kb/suggest', 'Kb::suggest');
$routes->get('kb/(:num)', 'Kb::show/$1');
$routes->post('kb/(:num)/vote', 'Kb::vote/$1', ['filter' => 'throttle:10,300']);

$routes->get('submit', 'Submit::form');
$routes->post('submit', 'Submit::create', ['filter' => 'throttle:5,300']);
$routes->get('submit/done', 'Submit::done');

$routes->get('track', 'Track::form');
$routes->post('track', 'Track::lookup', ['filter' => 'throttle:10,300']);
$routes->post('track/resend', 'Track::resend', ['filter' => 'throttle:3,300']);
$routes->get('track/view', 'Track::view');
$routes->post('track/reply', 'Track::reply', ['filter' => 'throttle:10,300']);
$routes->post('track/feedback', 'Track::feedback', ['filter' => 'throttle:5,300']);
$routes->get('track/leave', 'Track::leave');

$routes->get('files/(:num)', 'Files::download/$1');
$routes->get('verifikasi/(:segment)', 'Laptop::verify/$1', ['filter' => 'throttle:30,300']);

// ---- Portal dosen ----
$routes->get('dosen/login', 'Dosen::login');
$routes->get('dosen', 'Dosen::index');
$routes->get('dosen/lapor', 'Dosen::lapor');

// ---- Auth (Shield). Login dibatasi laju; registrasi dimatikan lewat Config\Auth ----
$routes->post('login', '\App\Controllers\Auth\LoginController::loginAction', ['filter' => 'throttle:10,300']);
service('auth')->routes($routes, ['except' => ['register', 'magic-link']]);

// ---- Area login ----
$routes->group('', ['filter' => 'session'], static function ($routes) {
    $routes->get('dashboard', 'Dashboard::index');
    $routes->get('tickets/(:segment)', 'Tickets::show/$1');
    $routes->post('tickets/(:segment)/reply', 'Tickets::reply/$1');
    $routes->post('tickets/(:segment)/feedback', 'Tickets::feedback/$1');
    $routes->get('account', 'Account::index');
    $routes->post('account/password', 'Account::password');
});

// ---- Staf (teknisi + admin) ----
$routes->group('', ['filter' => 'permission:tickets.manage'], static function ($routes) {
    $routes->post('tickets/(:segment)/update', 'Tickets::update/$1');
    $routes->post('tickets/(:segment)/spam', 'Tickets::spamReview/$1');
    $routes->get('reports', 'Admin\Reports::index');
    $routes->get('reports/export', 'Admin\Reports::export');
});

// ---- Admin ----
$routes->group('admin', ['filter' => 'permission:users.manage', 'namespace' => 'App\Controllers\Admin'], static function ($routes) {
    $routes->get('users', 'Users::index');
    $routes->get('users/new', 'Users::new');
    $routes->post('users', 'Users::create');
    $routes->get('users/(:num)', 'Users::edit/$1');
    $routes->post('users/(:num)', 'Users::update/$1');
    $routes->post('users/(:num)/reset', 'Users::reset/$1');
    $routes->post('users/(:num)/delete', 'Users::delete/$1');
    $routes->get('audit', 'Users::audit');
    $routes->get('blocklist', 'Blocklist::index');
    $routes->post('blocklist', 'Blocklist::add');
    $routes->post('blocklist/(:num)/delete', 'Blocklist::remove/$1');
});
$routes->group('admin', ['filter' => 'permission:catalog.manage', 'namespace' => 'App\Controllers\Admin'], static function ($routes) {
    $routes->get('catalog', 'Catalog::index');
    $routes->post('categories', 'Catalog::saveCategory');
    $routes->post('categories/(:num)/delete', 'Catalog::deleteCategory/$1');
    $routes->post('sla', 'Catalog::saveSla');
    $routes->get('kb', 'Catalog::kb');
    $routes->get('kb/new', 'Catalog::kbForm');
    $routes->get('kb/(:num)', 'Catalog::kbForm/$1');
    $routes->post('kb', 'Catalog::kbSave');
    $routes->post('kb/(:num)/delete', 'Catalog::kbDelete/$1');
    $routes->post('announcements', 'Catalog::saveAnnouncement');
    $routes->post('announcements/(:num)/delete', 'Catalog::deleteAnnouncement/$1');
});

// ---- Permintaan laptop: Dosen/Tendik ----
$routes->group('laptop', ['filter' => 'permission:laptop.request'], static function ($routes) {
    $routes->get('/', 'Laptop::index');
    $routes->get('new', 'Laptop::new');
    $routes->post('/', 'Laptop::create', ['filter' => 'throttle:5,300']);
    $routes->get('(:num)', 'Laptop::show/$1');
    $routes->post('(:num)/cancel', 'Laptop::cancel/$1');
});
// Surat rekomendasi: pemohon pemilik atau peninjau; akses dicek di controller.
$routes->get('laptop/(:num)/letter', 'Laptop::letter/$1', ['filter' => 'session']);

// ---- Permintaan laptop: verifikasi Admin/Superadmin ----
$routes->group('admin', ['filter' => 'permission:laptop.review', 'namespace' => 'App\Controllers\Admin'], static function ($routes) {
    $routes->get('laptop', 'LaptopRequests::index');
    $routes->get('laptop/(:num)', 'LaptopRequests::show/$1');
    $routes->post('laptop/(:num)/review', 'LaptopRequests::review/$1');
});

// ---- Superadmin: penandatangan surat (Kepala Biro IT) ----
$routes->group('admin', ['filter' => 'permission:signature.manage', 'namespace' => 'App\Controllers\Admin'], static function ($routes) {
    $routes->get('letter-settings', 'LetterSettings::index');
    $routes->post('letter-settings', 'LetterSettings::save');
    $routes->get('letter-settings/signature', 'LetterSettings::signature');
});
