<?php
/**
 * ReceiptGenPro — the switch to 2027 (theme 1.6.3)
 *
 * At RF_2027_SWITCH (1 January 2027, 00:00 in Virginia, 05:00 UTC; see
 * inc/rent-laws.php):
 *  - the Virginia rent escrow text says "Since 1 January 2027" (rent-laws.php,
 *    no database change) and its sitemap date moves (content-dates.php);
 *  - the guide /how-to-make-a-receipt/ gets "(2027)" in its title, here,
 *    only if the title is still exactly the old one;
 *  - example dates and year-prefixed receipt numbers in guides and FAQs
 *    (rf_new_year_2027_examples()) move to 2027, each exact text only if
 *    it is still there. Facts of 2026 stay: legal "Last updated" dates,
 *    law dates, the 2026 tax year's donation limits, and the worked
 *    record-keeping example in /how-long-should-you-keep-business-receipts/;
 *  - the whole LiteSpeed page cache is purged once, so the cached pages show
 *    the new text and the new copyright year.
 *
 * The owner wants the new year everywhere the text is not a 2026 fact,
 * whatever people search (29 Dec 2026). The SEO title of that guide has
 * no year and is not touched.
 *
 * The task is a WP-Cron event at the switch time, and is also started by
 * the first uncached request or admin page after it, so it runs even if
 * WP-Cron is late. It runs once: rf_new_year_2027 records when it ran.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** Guide titles that move to the new year: slug => array( old, new ). */
function rf_new_year_2027_titles() {
	return array(
		'how-to-make-a-receipt' => array(
			'How to Make a Receipt: The Complete Guide (2026)',
			'How to Make a Receipt: The Complete Guide (2027)',
		),
	);
}

/**
 * Example years in the database text: slug => array( post type, list of
 * array( find, replace ) ). Every 'find' was read in the live REST content
 * on 29 Dec 2026; each is replaced wherever it appears in that post.
 */
function rf_new_year_2027_examples() {
	return array(
		'how-to-make-a-receipt'                            => array( 'post', array( array( '2026-0147', '2027-0147' ), array( '14 October 2026', '14 October 2027' ) ) ),
		'receipt-vs-invoice-whats-the-difference'          => array( 'post', array( array( 'Receipt 2026-012', 'Receipt 2027-012' ), array( 'Receipt 2026-013', 'Receipt 2027-013' ), array( 'INV-2026-001 for invoices and 2026-001', 'INV-2027-001 for invoices and 2027-001' ) ) ),
		'how-to-fill-out-a-rent-receipt'                   => array( 'post', array( array( '31, 2026', '31, 2027' ), array( 'March 1, 2026', 'March 1, 2027' ) ) ),
		'how-to-create-a-receipt-for-freelance-work'       => array( 'post', array( array( 'August 12, 2026', 'August 12, 2027' ), array( 'August 20, 2026', 'August 20, 2027' ) ) ),
		'how-to-write-a-cash-receipt'                      => array( 'post', array( array( 'April 2, 2026', 'April 2, 2027' ), array( 'May 1, 2026', 'May 1, 2027' ) ) ),
		'receipt-numbering-system-how-to-number-receipts'  => array( 'post', array( array( '2026-001, 2026-002', '2027-001, 2027-002' ), array( 'RENT-2026-001, HTL-2026-014', 'RENT-2027-001, HTL-2027-014' ) ) ),
		'receipt-requirements-for-small-businesses-in-the-usa' => array( 'post', array( array( '3 November 2026', '3 November 2027' ) ) ),
		'how-to-create-a-donation-receipt-for-nonprofits'  => array( 'post', array( array( 'received on 12 March 2026', 'received on 12 March 2027' ) ) ),
		'payment-receipt'                                  => array( 'page', array( array( '2026-001, 2026-002', '2027-001, 2027-002' ) ) ),
		'taxi-receipt'                                     => array( 'page', array( array( '2026-001, 2026-002', '2027-001, 2027-002' ) ) ),
		'childcare-receipt'                                => array( 'page', array( array( '31, 2026', '31, 2027' ) ) ),
		'rent-receipt'                                     => array( 'page', array( array( 'March 2026', 'March 2027' ) ) ),
	);
}

function rf_new_year_2027_done() {
	$state = get_option( 'rf_new_year_2027' );
	return is_array( $state ) && ! empty( $state['done'] );
}

function rf_new_year_2027_run() {
	if ( ! rf_is_2027() || rf_new_year_2027_done() || wp_installing() ) {
		return;
	}
	// One run at a time; add_option() fails if another request got there first.
	if ( ! add_option( 'rf_new_year_2027', array( 'started' => gmdate( 'c' ) ), '', true ) ) {
		$state = get_option( 'rf_new_year_2027' );
		if ( ! is_array( $state ) || empty( $state['started'] ) || time() - strtotime( $state['started'] ) < 10 * MINUTE_IN_SECONDS ) {
			return;
		}
	}

	$log = array();
	foreach ( rf_new_year_2027_titles() as $slug => $titles ) {
		$found = get_posts( array( 'name' => $slug, 'post_type' => 'post', 'post_status' => 'publish', 'numberposts' => 1 ) );
		if ( ! $found ) {
			$log[] = "/$slug/: not found";
		} elseif ( $found[0]->post_title !== $titles[0] ) {
			$log[] = "/$slug/: title was edited, left alone";
		} else {
			wp_update_post( array( 'ID' => $found[0]->ID, 'post_title' => wp_slash( $titles[1] ) ) );
			$log[] = "/$slug/: title now {$titles[1]}";
		}
	}

	$kses = (bool) has_filter( 'content_save_pre', 'wp_filter_post_kses' );
	kses_remove_filters();
	foreach ( rf_new_year_2027_examples() as $slug => $page ) {
		$found = get_posts( array( 'name' => $slug, 'post_type' => $page[0], 'post_status' => 'publish', 'numberposts' => 1 ) );
		if ( ! $found ) {
			$log[] = "/$slug/: not found";
			continue;
		}
		$content = $found[0]->post_content;
		foreach ( $page[1] as $pair ) {
			$count   = 0;
			$content = str_replace( $pair[0], $pair[1], $content, $count );
			$log[]   = "/$slug/: {$pair[0]}: " . ( $count ? "$count replaced" : 'not found, left alone' );
		}
		if ( $content !== $found[0]->post_content ) {
			wp_update_post( array( 'ID' => $found[0]->ID, 'post_content' => wp_slash( $content ) ) );
		}
	}
	if ( $kses ) {
		kses_init_filters();
	}

	update_option( 'rf_new_year_2027', array( 'done' => gmdate( 'c' ), 'log' => $log ), true );
	do_action( 'litespeed_purge_all' );
}
add_action( 'rf_new_year_2027', 'rf_new_year_2027_run' );
add_action( 'admin_init', 'rf_new_year_2027_run' );

function rf_new_year_2027_schedule() {
	if ( wp_installing() ) {
		return;
	}
	$next = wp_next_scheduled( 'rf_new_year_2027' ); // the cron option is autoloaded
	if ( ! rf_is_2027() ) {
		if ( ! $next ) {
			wp_schedule_single_event( RF_2027_SWITCH, 'rf_new_year_2027' );
		}
	} elseif ( ! $next && ! wp_doing_cron() && ! rf_new_year_2027_done() ) {
		wp_schedule_single_event( time(), 'rf_new_year_2027' );
	}
}
add_action( 'init', 'rf_new_year_2027_schedule', 31 );
