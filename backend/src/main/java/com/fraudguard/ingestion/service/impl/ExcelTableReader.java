package com.fraudguard.ingestion.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.*;

import org.apache.poi.openxml4j.util.ZipSecureFile;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.NumberToTextConverter;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.io.ByteArrayInputStream;
import java.util.*;
import java.util.zip.ZipInputStream;

@Component
public class ExcelTableReader {
    public ExcelTableReader() {
        ZipSecureFile.setMaxEntrySize(2 * 1024 * 1024);
        ZipSecureFile.setMaxTextSize(2 * 1024 * 1024);
    }

    public List<JsonNode> rows(byte[] file) {
        if (file == null || file.length == 0 || file.length > 1048576) throw bad();
        boundedArchive(file);
        try (var workbook = WorkbookFactory.create(new ByteArrayInputStream(file))) {
            if (workbook.getNumberOfSheets() != 1) throw bad();
            var sheet = workbook.getSheetAt(0);
            var header = sheet.getRow(0);
            if (header == null
                    || header.getLastCellNum() < 1
                    || header.getLastCellNum() > 100
                    || sheet.getLastRowNum() < 1
                    || sheet.getLastRowNum() > 200) throw bad();
            var columns = new ArrayList<String>();
            for (int c = 0; c < header.getLastCellNum(); c++) {
                String name = value(header.getCell(c));
                if (name.isBlank()
                        || name.length() > 200
                        || !name.equals(name.strip())
                        || columns.contains(name)) throw bad();
                columns.add(name);
            }
            var result = new ArrayList<JsonNode>();
            int textSize = 0;
            for (int r = 1; r <= sheet.getLastRowNum(); r++) {
                var row = sheet.getRow(r);
                if (row == null) throw bad();
                if (row.getLastCellNum() > columns.size()) throw bad();
                ObjectNode object = JsonNodeFactory.instance.objectNode();
                for (int c = 0; c < columns.size(); c++) {
                    String value = value(row.getCell(c));
                    textSize += value.length();
                    if (textSize > 262144) throw bad();
                    object.put(columns.get(c), value);
                }
                result.add(object);
            }
            return result;
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw bad();
        }
    }

    private void boundedArchive(byte[] file) {
        if (file.length < 4 || file[0] != 'P' || file[1] != 'K') return;
        try (var zip = new ZipInputStream(new ByteArrayInputStream(file))) {
            long total = 0;
            int entries = 0;
            byte[] buffer = new byte[8192];
            while (zip.getNextEntry() != null) {
                if (++entries > 64) throw bad();
                int length;
                long size = 0;
                while ((length = zip.read(buffer)) != -1) {
                    size += length;
                    total += length;
                    if (size > 2097152 || total > 4194304) throw bad();
                }
            }
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw bad();
        }
    }

    private String value(Cell cell) {
        if (cell == null) return "";
        return switch (cell.getCellType()) {
            case STRING -> cell.getStringCellValue();
            case BOOLEAN -> Boolean.toString(cell.getBooleanCellValue());
            case NUMERIC ->
                    DateUtil.isCellDateFormatted(cell)
                            ? cell.getLocalDateTimeCellValue().toString()
                            : NumberToTextConverter.toText(cell.getNumericCellValue());
            case BLANK -> "";
            default -> throw bad();
        };
    }

    private ResponseStatusException bad() {
        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Provide a single-sheet .xls/.xlsx table with 1-200 rows, 1-100 named columns and"
                        + " no formulas; timestamps must be ISO text with an offset");
    }
}
