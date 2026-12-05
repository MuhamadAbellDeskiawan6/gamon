(function (global) {
  function renderTablePagination(container, rows, page, pageSize, onPageChange) {
    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(Math.max(1, page), totalPages);
    const startIndex = (currentPage - 1) * pageSize;
    const visibleRows = rows.slice(startIndex, startIndex + pageSize);

    container.replaceChildren();
    container.className = 'flex flex-col gap-2 border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between';

    const summary = document.createElement('span');
    summary.textContent = `Menampilkan ${visibleRows.length ? startIndex + 1 : 0}–${startIndex + visibleRows.length} dari ${total} data`;
    container.appendChild(summary);

    if (totalPages > 1) {
      const controls = document.createElement('div');
      controls.className = 'flex items-center justify-end gap-2';

      const makeButton = (label, nextPage, disabled) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.disabled = disabled;
        button.className = `rounded-lg border px-3 py-2 text-[11px] font-semibold ${disabled ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`;
        button.addEventListener('click', () => onPageChange(nextPage));
        return button;
      };

      controls.append(
        makeButton('Sebelumnya', currentPage - 1, currentPage === 1)
      );
      const pageLabel = document.createElement('span');
      pageLabel.textContent = `Halaman ${currentPage} dari ${totalPages}`;
      controls.append(pageLabel, makeButton('Berikutnya', currentPage + 1, currentPage === totalPages));
      container.appendChild(controls);
    }

    return { page: currentPage, rows: visibleRows };
  }

  global.renderTablePagination = renderTablePagination;
})(window);
