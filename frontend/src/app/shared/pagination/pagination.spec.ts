import { TestBed } from '@angular/core/testing';
import { Pagination } from './pagination';

interface PaginationComponent {
  pages: () => number[];
  pageButtonClass: (item: number) => string;
  go: (target: number) => void;
}

function setup(page: number, totalPages: number, last = false) {
  TestBed.configureTestingModule({ imports: [Pagination] });
  const fixture = TestBed.createComponent(Pagination);
  fixture.componentRef.setInput('page', page);
  fixture.componentRef.setInput('totalPages', totalPages);
  fixture.componentRef.setInput('last', last);
  fixture.detectChanges();
  const emitted: number[] = [];
  fixture.componentInstance.pageChange.subscribe((value: number) => emitted.push(value));
  return {
    fixture,
    emitted,
    component: fixture.componentInstance as unknown as PaginationComponent,
  };
}

describe('Pagination', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('lists every page when there are up to seven pages', () => {
    const { component, fixture } = setup(1, 5);
    expect(component.pages()).toEqual([0, 1, 2, 3, 4]);
    expect(fixture.nativeElement.querySelectorAll('button').length).toBeGreaterThan(0);
    expect(fixture.nativeElement.textContent).toContain('2');
  });

  it('collapses distant pages with ellipses', () => {
    expect(setup(5, 12).component.pages()).toEqual([0, -1, 4, 5, 6, -1, 11]);
    TestBed.resetTestingModule();
    expect(setup(0, 12).component.pages()).toEqual([0, 1, 2, 3, -1, 11]);
    TestBed.resetTestingModule();
    expect(setup(11, 12).component.pages()).toEqual([0, -1, 8, 9, 10, 11]);
  });

  it('emits valid page changes and ignores invalid or current pages', () => {
    const { component, emitted } = setup(2, 5);

    component.go(3);
    component.go(2);
    component.go(-1);
    component.go(5);

    expect(emitted).toEqual([3]);
    expect(component.pageButtonClass(2)).toContain('bg-slate-900');
    expect(component.pageButtonClass(3)).toContain('border-slate-200');
  });

  it('renders nothing when there is a single page', () => {
    const { fixture } = setup(0, 1, true);
    expect(fixture.nativeElement.querySelector('nav')).toBeNull();
  });
});
