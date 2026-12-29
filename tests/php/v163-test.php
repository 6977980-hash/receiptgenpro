<?php
/**
 * Theme 1.6.3: the switch to 2027 (inc/new-year.php, rf_is_2027() in
 * inc/rent-laws.php). Runs without WordPress. Run: php tests/php/v163-test.php
 */

define( 'ABSPATH', __DIR__ . '/' );
define( 'RF_BRAND_NAME', 'ReceiptGenPro' );
define( 'MINUTE_IN_SECONDS', 60 );

$actions = array();
function add_action( $hook, $fn ) {
	$GLOBALS['actions'][ $hook ][] = $fn;
}
function add_filter() {}
function remove_action() {}
function date_i18n( $format ) {
	return gmdate( $format );
}
function home_url( $path = '' ) {
	return 'https://example.com' . $path;
}
function untrailingslashit( $s ) {
	return rtrim( $s, '/\\' );
}
function esc_html( $s ) {
	return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' );
}
function esc_url( $s ) {
	return esc_html( $s );
}
function wp_installing() {
	return false;
}
function wp_doing_cron() {
	return false;
}
function wp_slash( $s ) {
	return $s;
}
function has_filter() {
	return true;
}
function kses_remove_filters() {}
function kses_init_filters() {}

// A tiny WordPress: options, one post, cron and actions.
$options = array();
$posts   = array();
$updates = array();
$cron    = array();
$did     = array();
function get_option( $name ) {
	return $GLOBALS['options'][ $name ] ?? false;
}
function add_option( $name, $value ) {
	if ( isset( $GLOBALS['options'][ $name ] ) ) {
		return false;
	}
	$GLOBALS['options'][ $name ] = $value;
	return true;
}
function update_option( $name, $value ) {
	$GLOBALS['options'][ $name ] = $value;
	return true;
}
function get_posts( $args ) {
	return isset( $GLOBALS['posts'][ $args['name'] ] ) ? array( $GLOBALS['posts'][ $args['name'] ] ) : array();
}
function wp_update_post( $data ) {
	$GLOBALS['updates'][] = $data;
	return $data['ID'];
}
function do_action( $hook ) {
	$GLOBALS['did'][] = $hook;
}
function wp_next_scheduled( $hook ) {
	return $GLOBALS['cron'][ $hook ] ?? false;
}
function wp_schedule_single_event( $time, $hook ) {
	$GLOBALS['cron'][ $hook ] = $time;
	return true;
}

$theme = dirname( __DIR__, 2 ) . '/wp-content/themes/receiptgenpro';
foreach ( array( 'seo-meta', 'category-data', 'rent-laws', 'requirements', 'feature-pages', 'search-opportunities', 'content-dates', 'new-year' ) as $file ) {
	require $theme . '/inc/' . $file . '.php';
}

$failures = 0;
function check( $ok, $label ) {
	global $failures;
	if ( ! $ok ) {
		$failures++;
		echo "FAIL: $label\n";
	}
}

$before = 1798779599; // 31 Dec 2026, 23:59:59 in Virginia
$after  = 1798779600; // 1 Jan 2027, 00:00 in Virginia (05:00 UTC)

// ---- The clock -------------------------------------------------------------

check( '2027-01-01 05:00:00' === gmdate( 'Y-m-d H:i:s', RF_2027_SWITCH ), 'the switch is midnight in Virginia' );
check( ! rf_is_2027( $before ) && rf_is_2027( $after ), 'rf_is_2027() turns at the switch' );

// ---- Virginia ----------------------------------------------------------------

function virginia_text() {
	$law = rf_rent_receipt_laws()['virginia']; // rf_rent_law_entries() keeps one copy per request
	return implode( ' ', $law['topics'][0]['paras'] ) . ' ' . end( $law['faqs'] )[1];
}
$GLOBALS['rf_test_now'] = $before;
$text = virginia_text();
check( false !== strpos( $text, 'Until 1 January 2027, the tenant must also have paid' ), 'before: the old rule is the current one' );
check( false !== strpos( $text, 'From 1 January 2027 you no longer have to pay' ), 'before: the FAQ looks ahead' );
check( false === strpos( $text, 'Since 1 January 2027' ), 'before: nothing says "since"' );
check( '2026-11-22' === rf_content_dates()['rent-receipt-laws/virginia'], 'before: Virginia date stays' );

$GLOBALS['rf_test_now'] = $after;
$text = virginia_text();
check( false !== strpos( $text, 'Since 1 January 2027, the tenant pays each rent' ), 'after: the new rule is the current one' );
check( false !== strpos( $text, 'Before 2027, the tenant also had to have paid' ), 'after: the old rule is history' );
check( false !== strpos( $text, 'Since 1 January 2027 you no longer have to pay' ), 'after: the FAQ says "since"' );
check( false === strpos( $text, 'Until 1 January 2027' ) && false === strpos( $text, 'From 1 January 2027' ), 'after: no future tense left' );
check( '2027-01-01' === rf_content_dates()['rent-receipt-laws/virginia'], 'after: Virginia date moves to 1 Jan 2027' );
$html = shell_exec( 'php ' . escapeshellarg( __DIR__ . '/render-rent-law.php' ) . ' virginia' );
check( false !== strpos( (string) $html, 'Putting Rent in Escrow in Virginia' ), 'the Virginia page still renders' );

// ---- Theme texts with an example year ------------------------------------------

function numbering_meta() {
	return rf_v144_post_seo()['receipt-numbering-system-how-to-number-receipts'][1];
}
$GLOBALS['rf_test_now'] = $before;
check( false !== strpos( numbering_meta(), '(2026-001)' ), 'before: numbering meta says 2026-001' );
$GLOBALS['rf_test_now'] = $after;
check( false !== strpos( numbering_meta(), '(2027-001)' ), 'after: numbering meta says 2027-001' );
$embed = file_get_contents( $theme . '/template-parts/generator-embed.php' );
check( false !== strpos( $embed, "'25 Jan 2027', '01/25/2027', '25/01/2027', '2027-01-25'" ), 'date format examples have a 2027 set' );
$html = shell_exec( 'php ' . escapeshellarg( __DIR__ . '/render-generator.php' ) . ' 2>&1' );
check( false !== strpos( (string) $html, '(month first)' ), 'the generator still renders the date formats' );

// ---- The task: scheduling --------------------------------------------------------

check( in_array( 'rf_new_year_2027_run', $actions['rf_new_year_2027'], true ), 'the cron event runs the task' );
check( in_array( 'rf_new_year_2027_schedule', $actions['init'], true ), 'init schedules it' );

$GLOBALS['rf_test_now'] = $before;
rf_new_year_2027_schedule();
check( RF_2027_SWITCH === $cron['rf_new_year_2027'], 'before: one event at the switch' );
rf_new_year_2027_run();
check( array() === $updates && array() === $did && false === get_option( 'rf_new_year_2027' ), 'before: running it early does nothing' );

// ---- The task: after the switch ---------------------------------------------------

$GLOBALS['rf_test_now'] = $after;
$posts['how-to-make-a-receipt'] = (object) array( 'ID' => 42, 'post_title' => 'How to Make a Receipt: The Complete Guide (2026)', 'post_content' => '<td>2026-0147</td><td>14 October 2026</td>' );
$posts['how-long-should-you-keep-business-receipts'] = (object) array( 'ID' => 43, 'post_title' => 'x', 'post_content' => 'files their 2025 return on 10 April 2026.' );
$posts['donation-receipt'] = (object) array( 'ID' => 44, 'post_title' => 'x', 'post_content' => 'For the 2026 tax year, donors' );
$posts['taxi-receipt'] = (object) array( 'ID' => 45, 'post_title' => 'x', 'post_content' => 'such as 2026-001, 2026-002 makes' );
rf_new_year_2027_run();
check( array( 'ID' => 42, 'post_title' => 'How to Make a Receipt: The Complete Guide (2027)' ) === $updates[0], 'after: the guide title gets 2027' );
check( array( 'ID' => 42, 'post_content' => '<td>2027-0147</td><td>14 October 2027</td>' ) === $updates[1], 'after: the guide example gets 2027' );
check( array( 'ID' => 45, 'post_content' => 'such as 2027-001, 2027-002 makes' ) === $updates[2], 'after: the taxi FAQ numbers get 2027' );
check( 3 === count( $updates ), 'after: 2026 facts (worked example, tax year) are not touched' );
$log = implode( "\n", get_option( 'rf_new_year_2027' )['log'] );
check( false !== strpos( $log, '/rent-receipt/: not found' ), 'a missing page is logged' );
check( array( 'litespeed_purge_all' ) === $did, 'after: the cache is purged once' );
check( rf_new_year_2027_done(), 'after: the run is recorded' );
rf_new_year_2027_run();
check( 3 === count( $updates ) && 1 === count( $did ), 'it never runs twice' );

// A title the owner edited is left alone; the cache is still purged.
$options = array();
$updates = array();
$did     = array();
$posts = array( 'how-to-make-a-receipt' => (object) array( 'ID' => 42, 'post_title' => 'How to Make a Receipt (Owner edit)', 'post_content' => 'Owner text' ) );
rf_new_year_2027_run();
check( array() === $updates && array( 'litespeed_purge_all' ) === $did, 'an edited title and text are left alone' );
check( false !== strpos( implode( ' ', get_option( 'rf_new_year_2027' )['log'] ), 'left alone' ), 'and the log says so' );

// A late WP-Cron: the first request after the switch schedules it now.
$options = array();
$cron    = array();
rf_new_year_2027_schedule();
check( isset( $cron['rf_new_year_2027'] ), 'after: a missed event is scheduled right away' );

if ( $failures ) {
	echo "$failures failure(s)\n";
	exit( 1 );
}
echo "v163 checks passed\n";
