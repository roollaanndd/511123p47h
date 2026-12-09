// Shared mobile navigation patterns for the Agent app and the B2B app.
//
//  #1 Shrinks on scroll      useScrollChrome().compact
//  #2 Floating pill          AgDock (agent) / B2BMobileTabBar (b2b)
//  #3 Grows into a menu      expandable dock / tab bar sheets
//  #4 Swipe between tabs     useSwipeNavigation + neighbourTab
//  #5 Animated icons         AnimatedNavIcon
//  #6 Search at the bottom   bottom search field in the grown menu, matchesQuery
//  #7 Push-over drawer       PushDrawer + `.nav-push-layer`
//  #8 Hold for shortcuts     useLongPress + ShortcutMenu
//  #9 Collapsing title       useScrollChrome().progress / heading observer
//  #10 Swipe back anywhere   useSwipeNavigation + useNavHistory + SwipeEdgeIndicator

export * from './gestures';
export * from './hooks';
export * from './components';
