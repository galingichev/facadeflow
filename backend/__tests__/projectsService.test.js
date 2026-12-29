const mockFrom = jest.fn();

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({
    from: mockFrom,
  })),
}));

function createQuery(data = [], error = null) {
  return {
    data,
    error,
    select: jest.fn(function select() { return this; }),
    in: jest.fn(function filterIn() { return this; }),
    eq: jest.fn(function filterEq() { return this; }),
    order: jest.fn(function order() { return this; }),
    maybeSingle: jest.fn(function maybeSingle() { return this; }),
    single: jest.fn(function single() { return this; }),
    insert: jest.fn(function insert() { return this; }),
    update: jest.fn(function update() { return this; }),
    delete: jest.fn(function deleteRow() { return this; }),
  };
}

describe('projectsService', () => {
  beforeEach(() => {
    jest.resetModules();
    mockFrom.mockReset();
  });

  test('getProjects hydrates the latest expense while keeping aggregate financial totals', async () => {
    const projectsQuery = createQuery([
      {
        id: 'project-1',
        name: 'Client Demo: Plovdiv Hotel Rainscreen',
        contract_value: 118000,
        budget: 83500,
        status: 'in_progress',
      },
      {
        id: 'project-2',
        name: 'Client Demo: Boyana Villa Curtain Wall',
        contract_value: 28000,
        budget: 18400,
        status: 'inquired',
      },
    ]);
    const expensesQuery = createQuery([
      {
        id: 'expense-3',
        project_id: 'project-1',
        category: 'transport',
        description: 'Scaffold and panel delivery',
        amount: 1450,
        expense_date: '2026-05-30',
        vendor: 'TransBuild Logistics',
        created_at: '2026-05-30T10:00:00.000Z',
        updated_at: '2026-05-30T10:00:00.000Z',
      },
      {
        id: 'expense-2',
        project_id: 'project-1',
        category: 'labor',
        description: 'Installation crew week 1',
        amount: 9200,
        expense_date: '2026-05-29',
        vendor: 'Facade Team 2',
        created_at: '2026-05-29T10:00:00.000Z',
        updated_at: '2026-05-29T10:00:00.000Z',
      },
      {
        id: 'expense-1',
        project_id: 'project-1',
        category: 'materials',
        description: 'Aluminium composite panels deposit',
        amount: 18600,
        expense_date: '2026-05-24',
        vendor: 'AluPanel BG',
        created_at: '2026-05-24T10:00:00.000Z',
        updated_at: '2026-05-24T10:00:00.000Z',
      },
    ]);
    mockFrom.mockImplementation((table) => {
      if (table === 'projects') return projectsQuery;
      if (table === 'project_expenses') return expensesQuery;
      throw new Error(`Unexpected table: ${table}`);
    });

    const projectsService = require('../services/projectsService');
    const projects = await projectsService.getProjects();

    expect(projects[0].expenses).toEqual([expensesQuery.data[0]]);
    expect(projects[0].financials).toMatchObject({
      actual_cost: 29250,
      expense_count: 3,
      actual_profit: 88750,
    });
    expect(projects[1].expenses).toEqual([]);
    expect(projects[1].financials).toMatchObject({
      actual_cost: 0,
      expense_count: 0,
      actual_profit: 28000,
    });
  });

  test.each([
    ['blank string', ''],
    ['whitespace string', '   '],
    ['invalid text', 'not-a-number'],
    ['zero', 0],
    ['negative', -25],
    ['negative comma', '-25,50'],
    ['negative dot', '-25.50'],
  ])('createProjectExpense rejects %s amount before inserting', async (_label, amount) => {
    const projectsService = require('../services/projectsService');

    await expect(projectsService.createProjectExpense('project-1', {
      category: 'materials',
      description: 'Aluminium profiles',
      amount,
    })).rejects.toMatchObject({
      name: 'ValidationError',
      statusCode: 400,
      message: 'Expense amount must be greater than 0',
    });

    expect(mockFrom).not.toHaveBeenCalled();
  });

  test('createProjectExpense accepts a positive amount', async () => {
    const expense = {
      id: 'expense-1',
      project_id: 'project-1',
      category: 'materials',
      description: 'Aluminium profiles',
      amount: 125.5,
    };
    const query = createQuery(expense);
    mockFrom.mockReturnValue(query);

    const projectsService = require('../services/projectsService');
    const result = await projectsService.createProjectExpense('project-1', {
      category: 'materials',
      description: '  Aluminium profiles  ',
      amount: '125.50',
    }, { userId: '11111111-1111-4111-8111-111111111111' });

    expect(result).toEqual(expense);
    expect(query.insert).toHaveBeenCalledWith({
      category: 'materials',
      description: 'Aluminium profiles',
      amount: 125.5,
      project_id: 'project-1',
      created_by: '11111111-1111-4111-8111-111111111111',
    });
  });
});

describe('FAC-30 strict write boundary', () => {
  const service = require('../services/projectsService');
  beforeEach(() => mockFrom.mockReset());
  test.each(['1.234', '1e2', '1,2.3', '-25,50', true, [5]])('reject %j before writing', async amount => {
    const invalid = { statusCode: 400 };
    await expect(service.createProject({name:'Test', client_id:'c', budget:amount})).rejects.toMatchObject(invalid);
    await expect(service.updateProject('p',{contract_value:amount})).rejects.toMatchObject(invalid);
    await expect(service.updateProjectExpense('p','e',{amount})).rejects.toMatchObject(invalid);
    await expect(service.createProjectExpense('p',{category:'materials',description:'Test',amount})).rejects.toMatchObject(invalid);
    expect(mockFrom).not.toHaveBeenCalled();
  });
  test('write normalized cents', async () => {
    const query = createQuery(null);
    mockFrom.mockReturnValue(query);
    await service.updateProject('p',{contract_value:'90,21',budget:'50.11'});
    await service.updateProjectExpense('p','e',{amount:'12,34'});
    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({contract_value:90.21,budget:50.11}));
    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({amount:12.34}));
  });
});

test('FAC-31 estimates distinguish clearing, zero and normalized cents', async () => {
  const service = require('../services/projectsService');
  const query = createQuery(null);
  mockFrom.mockReset().mockReturnValue(query);
  for (const [raw, value] of [[null,null],[0,0],['1,02',1.02],['1.21',1.21]]) {
    await service.updateProject('p', {estimated_remaining_cost: raw});
    expect(query.update).toHaveBeenLastCalledWith(expect.objectContaining({estimated_remaining_cost:value}));
  }
  for (const raw of ['-1','1,002','1.2,3','']) {
    await expect(service.updateProject('p',{estimated_remaining_cost:raw})).rejects.toMatchObject({statusCode:400});
  }
});
