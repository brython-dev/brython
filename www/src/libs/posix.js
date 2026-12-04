/*
This module provides access to operating system functionality that is
standardized by the C Standard and the POSIX standard (a thinly
disguised Unix interface).  Refer to the library manual and
corresponding Unix manual entries for more information on calls.
*/
"use strict";
(function($B) {

var _b_ = $B.builtins

function _randint(a, b) {
    return parseInt(Math.random() * (b - a + 1) + a)
}

function get_file(name) {
    try {
        return _b_.open(name, 'rb')
    } catch(err) {
        return $B.NULL
    }
}

function has_listdir(dirpath) {
    try {
        let f = _b_.open(dirpath + '/__directory__.json')
        return true
    } catch(err) {
        return false
    }
}

function get_info(dirpath) {
    try {
        let f = _b_.open(dirpath + '/__directory__.json')
        let content = $B.$call($B.$getattr($B.get_class(f), 'read'), f)
        return JSON.parse(content)
    } catch(err) {
        return $B.NULL
    }
}

var stat_result = $B.make_type("stat_result")
$B.set_to_dict(stat_result, "__module__", "os")

stat_result.$factory = function(filename) {
    filename = _b_.str.$factory(filename)
    if ($B.file_cache && $B.file_cache.hasOwnProperty(filename)) {
        var f = $B.file_cache[filename]
        var infos = {
                st_atime: __BRYTHON__.timestamp,
                st_ctime: f.ctime,
                st_mtime: f.mtime,
                st_uid: -1,
                st_gid: -1,
                st_ino: -1,
                st_mode: 0o100000,
                st_size: f.length
        }
        for (let item of ["mtime", "ctime", "atime_ns", "mtime_ns", "ctime_ns"]) {
            infos["st_" + item] = infos.st_atime
        }
        var res = {
            ob_type: stat_result
        }
        $B.init_dict(res)
        $B.assign_dict(res, infos)
        return res
    } else if ($B.files && $B.files.hasOwnProperty(filename)) {
        var f = $B.files[filename],
            infos = {
                st_atime: __BRYTHON__.timestamp,
                st_ctime: f.ctime,
                st_mtime: f.mtime,
                st_uid: -1,
                st_gid: -1,
                st_ino: -1,
                st_mode: 0,
                st_size: f.content.length
            };
        for (let item of ["mtime", "ctime", "atime_ns", "mtime_ns", "ctime_ns"]) {
            infos["st_" + item] = infos.st_atime
        }
        let res = {
            ob_type: stat_result
        }
        $B.init_dict(res)
        $B.assign_dict(res, infos)
        return res
    } else {
        if (has_listdir(filename)) {
            return {
                st_mode: 0o40777
            }
        }
        let file = get_file(filename)
        if (filename !== $B.NULL) {
            return {
                st_mode: 0o100666
            }
        }
        $B.RAISE(_b_.OSError, 'no information available for file ' +
            filename)
    }
}

$B.set_func_names(stat_result, "posix")
$B.finalize_type(stat_result)

var module = {
    F_OK: 0,
    O_APPEND: 8,
    O_BINARY: 32768,
    O_CREAT: 256,
    O_EXCL: 1024,
    O_NOINHERIT: 128,
    O_RANDOM: 16,
    O_RDONLY: 0,
    O_RDWR: 2,
    O_SEQUENTIAL: 32,
    O_SHORT_LIVED: 4096,
    O_TEMPORARY: 64,
    O_TEXT: 16384,
    O_TRUNC: 512,
    O_WRONLY: 1,
    P_DETACH: 4,
    P_NOWAIT: 1,
    P_NOWAITO: 3,
    P_OVERLAY: 2,
    P_WAIT: 0,
    R_OK: 4,
    TMP_MAX: 32767,
    W_OK: 2,
    X_OK: 1,
    _have_functions: $B.$list(['MS_WINDOWS']),
    _path_normpath: function(p) {
        return p
    },
    environ: _b_.dict.$from_array(
        [['PYTHONPATH', $B.brython_path],
         ['PYTHONUSERBASE', ' ']]),
    error: _b_.OSError,
    fspath: function(path) {
        return path
    },
    getcwd: function() {
        return $B.brython_path
    },
    getpid: function() {
        return 0
    },
    listdir: function(dir) {
        let info = get_info(dir)
        if (info === $B.NULL) {
            $B.RAISE(_b_.NotImplementedError, 'listdir not available')
        }
        return info.dirs.concat(info.files.map(x => x[0]))
    },
    lstat: function(filename) {
        return stat_result.$factory(filename)
    },
    open: function(path, flags) {
        $B.RAISE(_b_.NotImplementedError, 'os.open is not implemented')
    },
    remove: function() {
        let $ = $B.args("remove", 1, {path: null}, arguments)

        let path = $.path
        let found_file = false

        if ($B.file_cache && $B.file_cache.hasOwnProperty(path)) {
            delete $B.file_cache[path]
            found_file = true
        }
        if ($B.files && $B.files.hasOwnProperty(path)) {
            delete $B.files[path]
            found_file = true
        }

        if (! found_file) {
            $B.RAISE(_b_.FileNotFoundError, `No such file or directory: '${path}'`)
        }

        return _b_.None
    },
    stat: function(filename) {
        return stat_result.$factory(filename)
    },
    stat_result: stat_result,
    urandom: function(n) {
        n = $B.PyNumber_Index(n) // integer only: TypeError on float
        if (n < 0) {
            $B.RAISE(_b_.ValueError, "negative argument not allowed")
        }
        n = Number(n)
        if (! Number.isSafeInteger(n)) {
            $B.RAISE(_b_.OverflowError,
                "cannot fit 'int' into an index-sized integer")
        }
        const randbytes = new Uint8Array(n);
        crypto.getRandomValues(randbytes);
        return _b_.bytes.$factory(Array.from(randbytes))
    },
    WTERMSIG: function() {
        return 0
    },
    WNOHANG: function() {
        return _b_.tuple.$factory([0, 0])
    }
}

for (let funcname of ["WCOREDUMP", "WIFCONTINUED", "WIFSTOPPED",
        "WIFSIGNALED", "WIFEXITED"]) {
        module[funcname] = () => false
}

for (let funcname of ["WEXITSTATUS", "WSTOPSIG", "WTERMSIG"]) {
        module[funcname] = () => _b_.None
}

for (let funcname of ["_exit", "_getdiskusage", "_getfileinformation", "_getfinalpathname",
    "_getfullpathname", "_isdir", "abort", "access", "chdir", "chmod",
    "close", "closerange", "device_encoding", "dup", "dup2",
    "execv", "execve", "fsat", "fsync", "get_terminal_size", "getcwdb",
    "getlogin", "getppid", "kill", "link", "lseek",
    "mkdir", "pipe", "read", "readlink", "rename",
    "replace", "rmdir", "spawnv", "spawnve", "startfile", "stat_float_times",
    "statvfs_result", "strerror", "symlink", "system", "terminal_size",
    "times", "times_result", "umask", "uname_result", "unlink", "utime",
    "waitpid", "write"]) {
        module[funcname] = (function(name) {
            return function() {
                $B.RAISE(_b_.NotImplementedError, "posix." + name +
                    " is not implemented")
            }
        })(funcname)
}

module.isatty = function() {
    return false
}

// putenv/unsetenv write to the same dict os.environ reads: numpy's
// reload guard calls os.putenv('OPENBLAS_MAIN_FREE', '1') then
// os.unsetenv() on purpose instead of touching os.environ, and each
// raised NotImplementedError here
module.putenv = function(name, value) {
    $B.$setitem(module.environ, name, value)
    return _b_.None
}

module.unsetenv = function(name) {
    try {
        $B.$delitem(module.environ, name)
    } catch (err) {}
    return _b_.None
}

$B.addToImported('posix', module)

})(__BRYTHON__)