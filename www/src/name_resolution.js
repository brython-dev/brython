(function($B) {

let _b_ = $B.builtins


function resolve_in_namespace(name, ns) {
    if (ns.$proxy) {
        // namespace is a proxy around the locals argument of exec()
        return ns[name] === undefined
            ? $B.NULL
            : ns[name]
    }
    if ($B.exact_type(ns, $B.module)) {
        return $B.module.tp_getattro(ns, name)
    }
    if (! ns.hasOwnProperty) {
        if (ns[name] !== undefined) {
            return ns[name]
        }
    } else if (ns.hasOwnProperty(name)) {
        return ns[name]
    }
    return $B.NULL
}

function search_in_exec_frame(name, frame) {
    let test = false // name == 'ValueError'
    if (test) {
        console.log('search in exec frame', frame)
    }
    let res
    let locals = frame[1],
        globals = frame[3]
    if (locals[$B.LOCALS_PROXY]) {
        res = locals[name]
    } else {
        res = _b_.dict.tp_funcs.get(locals, name, $B.NULL)
    }
    if (res !== $B.NULL) {
        return res
    } else {
        try {
            res = $B.$getitem(globals, name)
        } catch(err) {
            let builtins
            try {
                builtins = _b_.dict.$getitem(globals, '__builtins__')
            } catch(err) {
                $B.RAISE_IF_NOT(err, _b_.KeyError)
                builtins = _b_.__builtins__
            }
            if (builtins === _b_.__builtins__) {
                res = _b_[name]
                if (res !== undefined) {
                    return res
                }
                throw $B.name_error(name)
           } else {
                try {
                    res = _b_.dict.$getitem(builtins, name)
                } catch(err) {
                    $B.RAISE_IF_NOT(err, _b_.KeyError)
                    throw $B.name_error(name)
                }
            }
        }
    }
    return res
}

// Resolve a name in a list of namespaces
$B.RENV = function(name, namespaces, inum) {
    var test = false // name == 'a'
    if (test) {
        console.log('resolve in scopes', name, 'namespaces', namespaces)
    }
    for (var ns of namespaces.concat(_b_)) {
        if (ns === $B.exec_scope) {
            var exec_top,
                frame_obj = $B.frame_obj,
                frame
            while (frame_obj !== null) {
                frame = frame_obj.frame
                if (frame.is_exec_top) {
                    exec_top = frame
                    break
                }
                frame_obj = frame_obj.prev
            }
            if (exec_top) {
                for (var ns1 of [exec_top[1], exec_top[3]]) {
                    let v = resolve_in_namespace(name, ns1)
                    if (v !== $B.NULL) {
                        if (test) {
                            console.log(v.value)
                        }
                        return v
                    }
                }
            }
        } else {
            let v = resolve_in_namespace(name, ns)
            if (v !== $B.NULL) {
                if (test) {
                    console.log('in namespace', ns, v.value)
                }
                return v
            }
        }
    }
    var exc = $B.name_error(name)
    $B.set_inum(inum)
    throw exc
}

$B.RLOC = function(name, inum) {
    // version used to resolve a Name object at local level.
    var test = false // name == 'xjq'
    if (test) {
        console.log('resolve', name)
    }
    let frame_obj = $B.frame_obj
    if (frame_obj === null) {
        throw Error('frame obj is null')
    }
    let locals = frame_obj.frame[1]
    if (locals.hasOwnProperty(name)) {
        return locals[name]
    }
    let exc = $B.EXC(_b_.UnboundLocalError,
        `cannot access local variable '${name}' ` +
        `where it is not associated with a value`
    )
    $B.set_inum(exc, inum)
    throw exc
}

$B.RLOC_CLS = function(name, frame, inum) {
    // Version used to resolve a local name in a class body. If it is
    // not yet bound, search in locals, globals and builtins
    // (Language Reference 4.2.2)
    return $B.RENV(name, [frame[1], frame[3]], inum)
}

$B.RS = function(name, ns, inum) {
    // version used to resolve a Name object at module level. Search in
    // namespace and in _b_
    var test = false // name == 'a'
    if (test) {
        console.log('resolve', name, 'in namespace', ns, 'or _b_')
    }
    if (ns === $B.exec_scope) {
        var exec_top,
            frame_obj = $B.frame_obj,
            frame
        while (frame_obj !== null) {
            frame = frame_obj.frame
            if (frame.is_exec_top) {
                exec_top = frame
                break
            }
            frame_obj = frame_obj.prev
        }
        if (exec_top) {
            for (var ns1 of [exec_top[1], exec_top[3]]) {
                let v = resolve_in_namespace(name, ns1)
                if (v !== $B.NULL) {
                    if (test) {
                        console.log(v.value)
                    }
                    return v
                }
            }
        }
    } else {
        let v = resolve_in_namespace(name, ns)
        if (v !== $B.NULL) {
            if (test) {
                console.log('in namespace', ns, v.value)
            }
            return v
        }
    }
    if (Object.hasOwn(_b_, name)) {
        return _b_[name]
    }
    var exc = $B.name_error(name)
    $B.set_inum(inum)
    throw exc
}

$B.RGLOB = function(name, frame_obj, inum) {
    // Resolve in globals or builtins
    while (frame_obj !== null) {
        var frame = frame_obj.frame,
            v = resolve_in_namespace(name, frame[3])
        if (v !== $B.NULL) {
            return v
        }
        if (frame.is_exec_top) {
            break
        }
        frame_obj = frame_obj.prev
    }
    if (Object.hasOwn(_b_, name)) {
        return _b_[name]
    }
    $B.set_inum(inum)
    throw $B.name_error(name)
}

})(__BRYTHON__)