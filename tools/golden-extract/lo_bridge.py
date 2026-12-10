"""Minimal LibreOffice UNO bridge used to recalculate the reference spreadsheet headlessly.

The spreadsheet itself is NOT committed (reference/ is git-ignored). Run:
    python3 tools/golden-extract/extract_tccs39.py reference/<file>.xlsx packages/tccs39/test/golden
"""
import subprocess
import time

import uno  # provided by the LibreOffice python bindings
from com.sun.star.beans import PropertyValue


def _pv(name, value):
    p = PropertyValue()
    p.Name = name
    p.Value = value
    return p


class LibreOffice:
    def __init__(self, port=2002):
        self.proc = subprocess.Popen(
            ["soffice", "--headless", "--invisible", "--nologo", "--norestore",
             f"--accept=socket,host=localhost,port={port};urp;"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        local = uno.getComponentContext()
        resolver = local.ServiceManager.createInstanceWithContext("com.sun.star.bridge.UnoUrlResolver", local)
        last = None
        for _ in range(80):
            try:
                self.ctx = resolver.resolve(f"uno:socket,host=localhost,port={port};urp;StarOffice.ComponentContext")
                break
            except Exception as exc:  # noqa: BLE001 - retry until soffice is up
                last = exc
                time.sleep(0.5)
        else:
            raise RuntimeError(f"cannot connect to soffice: {last}")
        self.desktop = self.ctx.ServiceManager.createInstanceWithContext("com.sun.star.frame.Desktop", self.ctx)

    def open(self, path):
        return Workbook(self.desktop.loadComponentFromURL(uno.systemPathToFileUrl(path), "_blank", 0, (_pv("Hidden", True),)))

    def close(self):
        try:
            self.desktop.terminate()
        except Exception:  # noqa: BLE001
            pass
        self.proc.wait(timeout=30)


class Workbook:
    def __init__(self, doc):
        self.doc = doc

    def cell(self, sheet, addr):
        return self.doc.Sheets.getByName(sheet).getCellRangeByName(addr)

    def get(self, sheet, addr):
        c = self.cell(sheet, addr)
        t = c.Type.value
        if t == "EMPTY":
            return None
        if t == "TEXT":
            return c.String
        if t == "FORMULA":
            if c.getError() != 0:
                return {"error": c.getError()}
            if c.FormulaResultType2 == 2:
                return c.String if c.String != "" else None
            return c.Value
        return c.Value

    def set(self, sheet, addr, value):
        c = self.cell(sheet, addr)
        if value is None:
            c.setString("")
        elif isinstance(value, str):
            c.setString(value)
        else:
            c.setValue(value)

    def recalc(self):
        self.doc.calculateAll()

    def close(self):
        self.doc.close(True)
