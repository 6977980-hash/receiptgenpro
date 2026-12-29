<?php
/**
 * Theme 1.4.10 (verified audit of 25 Dec, N9): sitemap and schema dates
 * follow the text kept in the theme (inc/content-dates.php). Runs without
 * WordPress. Run: php tests/php/v1410-test.php
 *
 * fixtures/content-dates.json holds each page's date and a hash of its
 * theme text. When this test says a page's text changed, set that page's
 * date in inc/content-dates.php, then run it once with --update. For a fix
 * too small to count (a typo), only run --update.
 */

define( 'ABSPATH', __DIR__ . '/' );
define( 'RF_BRAND_NAME', 'ReceiptGenPro' );
date_default_timezone_set( 'UTC' );
// Texts that switch on 1 Jan 2027 (rf_is_2027) are hashed as before it.
$GLOBALS['rf_test_now'] = 1766620800;

$filters = array();
function add_action() {}
function remove_action() {}
function add_filter( $hook, $fn ) {
	$GLOBALS['filters'][ $hook ][] = $fn;
}
// Placeholders name the current month; a fixed one keeps the hashes stable.
function date_i18n( $format ) {
	return gmdate( $format, 1766620800 );
}
function home_url( $path = '' ) {
	return 'https://example.com' . $path;
}
function esc_html( $s ) {
	return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' );
}
function esc_attr( $s ) {
	return esc_html( $s );
}
function esc_url( $s ) {
	return esc_html( $s );
}
function get_post( $post = null ) {
	return $post ? $post : $GLOBALS['test_post'];
}
function get_option( $name ) {
	return array( 'page_on_front' => '7', 'date_format' => 'F j, Y' )[ $name ];
}
function get_page_uri( $post ) {
	return $post->path;
}
function wp_date( $format, $time ) {
	return gmdate( $format, $time );
}

$theme = dirname( __DIR__, 2 ) . '/wp-content/themes/receiptgenpro';
foreach ( array( 'category-data', 'sample-receipts', 'rent-laws', 'requirements', 'post-sources', 'schema', 'feature-pages', 'search-opportunities', 'content-dates' ) as $file ) {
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

// ---- The sitemap entry -------------------------------------------------------

function entry( $id, $path, $modified ) {
	$post = (object) array( 'ID' => $id, 'path' => $path, 'post_modified_gmt' => $modified );
	return rf_sitemap_lastmod( array( 'loc' => 'x', 'lastmod' => 'old' ), $post );
}
check( array( 'rf_sitemap_lastmod' ) === $filters['wp_sitemaps_posts_entry'], 'the sitemap filter is on' );
check( array( 'loc' => 'x', 'lastmod' => '2026-11-22T00:00:00+00:00' ) === entry( 1, 'rent-receipt-laws/virginia', '2026-10-14 21:02:48' ), 'Virginia moves to its escrow section' );
check( '2026-11-22T00:00:00+00:00' === entry( 1, 'rent-receipt-laws/new-york', '2026-10-14 21:02:46' )['lastmod'], 'New York moves to its lease copy section' );
check( '2026-12-25T00:00:00+00:00' === entry( 1, 'hotel-receipt', '2026-09-26 15:09:43' )['lastmod'], 'the hotel page moves' );
check( '2026-10-14T21:02:41+00:00' === entry( 1, 'rent-receipt-laws/california', '2026-10-14 21:02:41' )['lastmod'], 'California, unchanged, stays' );
check( '2026-09-26T15:09:47+00:00' === entry( 1, 'about-us', '2026-09-26 15:09:47' )['lastmod'], 'a page without a date stays' );
check( '2027-01-05T10:00:00+00:00' === entry( 1, 'hotel-receipt', '2027-01-05 10:00:00' )['lastmod'], 'a later edit in WordPress wins' );
check( '2026-12-25T00:00:00+00:00' === entry( 7, 'home', '2026-09-16 12:27:33' )['lastmod'], 'the front page uses the homepage date' );
check( '2026-09-16T12:00:00+00:00' === entry( 8, 'virginia', '2026-09-16 12:00:00' )['lastmod'], 'only the full path matches' );

$test_post = (object) array( 'ID' => 2, 'path' => 'what-is-a-vat-receipt', 'post_modified_gmt' => '2026-09-19 11:59:14' );
check( '2026-11-01T00:00:00+00:00' === rf_modified_date( 'c' ) && 'November 1, 2026' === rf_modified_date(), 'schema and the "Updated" line use the same date' );
foreach ( array( 'single.php', 'inc/schema.php', 'inc/feature-pages.php', 'inc/seo-meta.php' ) as $file ) {
	$src = file_get_contents( "$theme/$file" );
	check( false !== strpos( $src, 'rf_modified_date(' ) && false === strpos( $src, 'the_modified_date(' ), "$file uses rf_modified_date()" );
}

// ---- Dates follow the text ---------------------------------------------------

/** The fixed text of a page template, without its PHP and tags. */
function template_text( $file ) {
	$out = '';
	foreach ( token_get_all( file_get_contents( $file ) ) as $token ) {
		$out .= is_array( $token ) && T_INLINE_HTML === $token[0] ? $token[1] : '';
	}
	return trim( preg_replace( '/\s+/', ' ', strip_tags( $out ) ) );
}

/** Page path => the theme text a visitor sees on it. */
function page_texts( $theme ) {
	$pages  = array(
		''                         => template_text( "$theme/front-page.php" ),
		'receipt-templates'        => array( template_text( "$theme/page-receipt-templates.php" ), rf_hub_faqs() ),
		'verify-receipt'           => array( template_text( "$theme/page-verify-receipt.php" ), rf_verify_faqs() ),
		'receipt-generator-widget' => array( template_text( "$theme/page-receipt-widget.php" ), rf_widget_faqs() ),
		'methodology'              => template_text( "$theme/page-methodology.php" ),
		'receipt-requirements'     => array( template_text( "$theme/page-receipt-requirements.php" ), rf_requirements_faqs(), rf_receipt_purposes() ),
	);
	$extras  = rf_v144_category_extras();
	$samples = rf_sample_receipts();
	foreach ( rf_receipt_categories() as $slug => $cat ) {
		// Search titles, links to other pages and settings are not the page's text.
		unset( $cat['seo_title'], $cat['meta_description'], $cat['related'], $cat['icon'], $cat['purpose'] );
		foreach ( $cat['form']['extra'] ?? array() as $i => $field ) {
			unset( $cat['form']['extra'][ $i ]['same_as'] );
		}
		$pages[ $slug ] = array( $cat, $extras[ $slug ] ?? null, $samples[ $slug ][3] ?? null );
	}
	$list = array();
	foreach ( rf_rent_law_entries() as $sub => $law ) {
		$list[ $sub ] = array( $law['name'], $law['when_short'] ?? '', $law['citation'] ?? '' );
		unset( $law['meta'], $law['short'], $law['checked'] );
		$pages[ 'rent-receipt-laws/' . $sub ] = array( $law, rf_rent_laws_faqs( $sub ) );
	}
	$pages['rent-receipt-laws'] = array( $list, rf_rent_laws_faqs( '' ) );
	$faqs                       = rf_v144_post_faqs();
	foreach ( rf_v144_post_replacements() + $faqs as $slug => $unused ) {
		$pages[ $slug ] = array( rf_v144_post_replacements()[ $slug ] ?? null, $faqs[ $slug ] ?? null );
	}
	return $pages;
}

$dates = rf_content_dates();
$now   = array();
foreach ( page_texts( $theme ) as $path => $text ) {
	$now[ $path ] = array( 'date' => $dates[ $path ] ?? '', 'hash' => substr( sha1( json_encode( $text ) ), 0, 12 ) );
}
foreach ( $dates as $path => $date ) {
	check( isset( $now[ $path ] ), "/$path/ in rf_content_dates() is a page with theme text" );
	check( gmdate( 'Y-m-d', strtotime( $date ) ) === $date && strtotime( $date ) <= time(), "/$path/ has a real date that is not in the future" );
}

$fixture = __DIR__ . '/fixtures/content-dates.json';
if ( in_array( '--update', $argv, true ) ) {
	file_put_contents( $fixture, json_encode( $now, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES ) . "\n" );
}
$saved = json_decode( file_get_contents( $fixture ), true );
foreach ( $now as $path => $page ) {
	$old = $saved[ $path ] ?? null;
	if ( ! $old ) {
		check( false, "/$path/ is new: run this test with --update" );
	} elseif ( $old['hash'] !== $page['hash'] ) {
		check( false, "/$path/ has new text" . ( $old['date'] === $page['date'] ? ' but its date in inc/content-dates.php did not move' : '' ) . ' (see the top of this file)' );
	} else {
		check( $old['date'] === $page['date'], "/$path/ has a new date but the same text" );
	}
}

if ( $failures ) {
	exit( 1 );
}
echo 'OK: sitemap dates follow the text of ' . count( $now ) . " pages\n";
