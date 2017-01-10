var currentPanoId = null;

function getQueryVariable( query, variable) {

	var vars = query.split('&');
	for (var i = 0; i < vars.length; i++) {
		var pair = vars[i].split('=');
		if (decodeURIComponent(pair[0]) == variable) {
			return decodeURIComponent(pair[1]);
		}
	}
	console.log('Query variable %s not found', variable);
}

function checkForPanoId( url ) {

	if( url.indexOf( '!1s' ) != -1 ) {

		var pos = url.indexOf( '!1s' ) + 3;
		var npos = url.substr( pos ).indexOf( '!' );
		return url.substr( pos, npos );

	}

	return null;

}

function checkLink( url ) {

	var b = document.getElementById( 'link' );
	if( b ) {
		var url = b.getAttribute( 'href' );
		id = getQueryVariable( url, 'panoid' );
		if( id ) return id;
	}

	return null;

}

function getId( url ) {

	var a = document.createElement('a');
	a.href = url;

	return checkForPanoId( a.hash ) || checkForPanoId( a.pathname );

}

function check() {

	chrome.tabs.query( { active: true, currentWindow: true },function(tabs){
		var id = getId( tabs[ 0 ].url );
		currentPanoId = id;
		if( id ) {
			chrome.browserAction.setIcon( { path: 'assets/icon.png' });
		} else {
			chrome.browserAction.setIcon( { path: 'assets/appDisabledIcon.png' });
		}
	});

}

chrome.tabs.onActivated.addListener( function( info ) {
	check( info.tabId )
})

chrome.tabs.onCreated.addListener( function( tabId, info, tab ) {
	check( tabId )
} );

chrome.tabs.onUpdated.addListener( function( tabId, info, tab ) {
	check( tabId )
} );

var tabs = {};

chrome.runtime.onConnect.addListener(function(port) {

	function listener( msg ) {

		switch( msg.action ) {
		case 'start':
			tabs[ msg.tab.id ] = port;
			break;
		case 'load':
			loadFromId( currentPanoId, msg.zoom, msg.tab )
			break;
		}

	}

	port.onMessage.addListener( listener );
	port.onDisconnect.addListener( function() {
		port.onMessage.removeListener( listener );
		for( var tab in tabs ) {
			if( tabs[ tab ] === port ) {
				tabs[ tab ] = null;
				delete tabs[ tab ];
			}
		}
	} );

});

function sendMessageToTab( tabId, msg ) {

	if( tabs[ tabId ] ) {
		tabs[ tabId ].postMessage( msg );
	}

}

function loadFromId( id, zoom, tabId ) {

	sendMessageToTab( tabId, { action: 'start' } );

	var loader = new PANOMNOM.GoogleStreetViewLoader();

	loader.addEventListener( 'progress', function( e ) {
		sendMessageToTab( tabId, { action: 'setProgress', value: e.message } );
	} );

	loader.addEventListener( 'error', function( e ) {
		//showError( message );
		sendMessageToTab( tabId, { action: 'error', value: e } );
	} );

	loader.addEventListener( 'load', function() {

		var canvas = this.canvas;
		sendMessageToTab( tabId, { action: 'preparingDownload' } );

		canvas.toBlob(function(blob) {

			var url = window.URL.createObjectURL(blob);
			chrome.downloads.download( { url: url, filename: 'panorama-' + id + '-' + zoom + '.png' } );
			sendMessageToTab( tabId, { action: 'done' } );

		} );

	} );

	loader.load( id, zoom );

}

