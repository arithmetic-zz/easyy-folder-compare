#import <Python.h>
#import <Cocoa/Cocoa.h>
#import <stdatomic.h>

static atomic_bool quitting;
static NSURL *address;

static NSString *localized(NSString *english, NSString *german) {
    return [[NSLocale preferredLanguages].firstObject hasPrefix:@"de"] ? german : english;
}

static void openBrowser(void) {
    if (address && !quitting) [NSWorkspace.sharedWorkspace openURL:address];
}

static PyObject *ready(PyObject *self, PyObject *arg) {
    long port = PyLong_AsLong(arg);
    if (PyErr_Occurred()) return NULL;
    dispatch_async(dispatch_get_main_queue(), ^{
        address = [NSURL URLWithString:[NSString stringWithFormat:@"http://127.0.0.1:%ld/", port]];
        openBrowser();
    });
    Py_RETURN_NONE;
}

static PyObject *stopping(PyObject *self, PyObject *unused) {
    return PyBool_FromLong(quitting);
}

static PyMethodDef bridge[] = {
    {"ready", ready, METH_O, NULL},
    {"stopping", stopping, METH_NOARGS, NULL},
    {NULL}
};

static int runPython(BOOL smokeTest) {
    PyConfig config;
    PyConfig_InitIsolatedConfig(&config);
    config.site_import = 0;
    config.write_bytecode = 0;
    config.module_search_paths_set = 1;
    NSBundle *bundle = NSBundle.mainBundle;
    PyStatus status = PyConfig_SetBytesString(&config, &config.home, bundle.resourcePath.fileSystemRepresentation);
    for (NSString *item in @[@"stdlib.zip", @"app"]) {
        if (PyStatus_Exception(status)) break;
        NSString *path = [bundle.resourcePath stringByAppendingPathComponent:item];
        wchar_t *wide = Py_DecodeLocale(path.fileSystemRepresentation, NULL);
        if (!wide) {
            PyConfig_Clear(&config);
            return 1;
        }
        status = PyWideStringList_Append(&config.module_search_paths, wide);
        PyMem_RawFree(wide);
    }
    if (!PyStatus_Exception(status)) status = Py_InitializeFromConfig(&config);
    PyConfig_Clear(&config);
    if (PyStatus_Exception(status)) return 1;
    PyObject *module = PyImport_AddModule("__main__");
    int result = module ? PyModule_AddFunctions(module, bridge) : -1;
    if (!result) result = PyRun_SimpleString(smokeTest ?
        "import desktop; desktop.smoke_test()" :
        "import desktop; desktop.main(ready, stopping)");
    return Py_FinalizeEx() || result;
}

@interface AppDelegate : NSObject <NSApplicationDelegate>
@end

@implementation AppDelegate
- (void)show:(id)sender { openBrowser(); }
- (BOOL)applicationShouldHandleReopen:(NSApplication *)app hasVisibleWindows:(BOOL)visible {
    openBrowser();
    return YES;
}
- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication *)sender {
    quitting = true;
    return NSTerminateLater;
}
- (void)applicationDidFinishLaunching:(NSNotification *)notification {
    NSMenu *menu = [[NSMenu alloc] init];
    NSMenuItem *show = [menu addItemWithTitle:localized(@"Open in Browser", @"Im Browser öffnen")
        action:@selector(show:) keyEquivalent:@"o"];
    show.target = self;
    [menu addItem:[NSMenuItem separatorItem]];
    [menu addItemWithTitle:localized(@"Quit Easyy Folder Compare", @"Easyy Folder Compare beenden")
        action:@selector(terminate:) keyEquivalent:@"q"];
    NSMenu *bar = [[NSMenu alloc] init];
    [bar addItemWithTitle:@"" action:nil keyEquivalent:@""].submenu = menu;
    NSApp.mainMenu = bar;

    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        @autoreleasepool {
            int result = runPython(NO);
            dispatch_async(dispatch_get_main_queue(), ^{
                if (quitting) {
                    [NSApp replyToApplicationShouldTerminate:YES];
                } else {
                    NSAlert *alert = [[NSAlert alloc] init];
                    alert.messageText = @"Easyy Folder Compare";
                    alert.informativeText = localized(@"The local server could not start.",
                                                      @"Der lokale Server konnte nicht gestartet werden.");
                    [alert runModal];
                    exit(result ?: 1);
                }
            });
        }
    });
}
@end

int main(int argc, char **argv) {
    @autoreleasepool {
        if (argc == 2 && !strcmp(argv[1], "--smoke-test")) return runPython(YES);
        NSApplication *app = NSApplication.sharedApplication;
        __attribute__((objc_precise_lifetime)) AppDelegate *delegate = [AppDelegate new];
        app.delegate = delegate;
        [app run];
    }
    return 0;
}
