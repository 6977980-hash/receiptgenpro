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
 *  - the whole LiteSpeed page cache is purged once, so the cached pages show
 *    the new text and the new copyright year.
 *
 * Search Console (90 days to 27 Dec 2026) showed no query with "2026" in
 * it, so the year in the guide's title is not one that searchers type.
 * The SEO title of that guide has no year and is not touched.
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
